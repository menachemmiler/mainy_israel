import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { can, taskListFilter, visibleDivisionIds } from "@/lib/rbac/engine";
import { moneyJson } from "@/lib/api/money-json";
import { errorResponse, json, requirePrincipal } from "@/lib/api/http";
import type { AuthPrincipal } from "@/lib/rbac/types";

function divisionScope(principal: AuthPrincipal, domain: "TASK" | "PAYMENT_REQUEST" | "DONOR" | "PROJECT") {
  return visibleDivisionIds(principal, domain);
}

export async function GET() {
  try {
    const principal = await requirePrincipal();
    const entityId = principal.entityId;
    const readsBank = can(principal, "READ", "BANK");
    const readsTasks = can(principal, "READ", "TASK");
    const readsDonors = can(principal, "READ", "DONOR");
    const readsPayments = can(principal, "READ", "PAYMENT_REQUEST");
    const approvesPayments = can(principal, "APPROVE", "PAYMENT_REQUEST");
    const submitsPayments = can(principal, "CREATE", "PAYMENT_REQUEST");
    const taskFilter = readsTasks ? taskListFilter(principal) : null;
    const showOthers = Boolean(taskFilter && !taskFilter.assigneeId);

    const taskWhere: Prisma.TaskWhereInput = { entityId, status: { in: ["OPEN", "WAITING"] } };
    if (taskFilter?.assigneeId) taskWhere.assigneeId = principal.userId;
    else if (taskFilter?.divisionIds && taskFilter.divisionIds !== "entity") {
      taskWhere.OR = [{ divisionId: { in: taskFilter.divisionIds } }, { divisionId: null }];
    }

    const paymentScope = readsPayments ? divisionScope(principal, "PAYMENT_REQUEST") : null;
    const paymentWhere: Prisma.PaymentRequestWhereInput = {
      entityId,
      archivedAt: null,
      status: { in: ["pending_approval", "needs_info", "draft"] },
    };
    if (paymentScope && paymentScope !== "entity") {
      paymentWhere.OR = paymentScope.length
        ? [{ divisionId: { in: paymentScope } }, { divisionId: null }]
        : [{ id: { in: [] } }];
    }

    const donorScope = readsDonors ? divisionScope(principal, "DONOR") : null;
    const donorWhere: Prisma.CommitmentWhereInput = {
      entityId,
      status: { in: ["PENDING", "FAILED", "PARTIAL"] },
    };
    if (donorScope && donorScope !== "entity") {
      donorWhere.allocations = {
        some: { divisionId: { in: donorScope.length ? donorScope : ["__none__"] } },
      };
    }

    const [accounts, openTasks, overdueTasks, drafts, staleDonors, myTasks, otherTasks, payments, needsMe, decisions, missingOthers] =
      await Promise.all([
        readsBank
          ? prisma.bankAccount.findMany({ where: { entityId, status: "ACTIVE" } })
          : Promise.resolve([]),
        readsTasks ? prisma.task.count({ where: taskWhere }) : Promise.resolve(0),
        readsTasks
          ? prisma.task.count({ where: { ...taskWhere, dueAt: { lt: new Date() } } })
          : Promise.resolve(0),
        readsBank
          ? prisma.transferDraft.findMany({
              where: {
                bankAccount: { entityId },
                status: { in: ["MOCK_PREPARED", "LOCAL_DRAFT", "AWAITING_SIGNATURES", "AWAITING_BANK_VERIFY"] },
              },
              take: 8,
              orderBy: { createdAt: "desc" },
            })
          : Promise.resolve([]),
        readsDonors ? prisma.commitment.count({ where: donorWhere }) : Promise.resolve(0),
        readsTasks
          ? prisma.task.findMany({
              where: { ...taskWhere, assigneeId: principal.userId },
              include: { contact: true },
              orderBy: { priority: "desc" },
              take: 10,
            })
          : Promise.resolve([]),
        showOthers
          ? prisma.task.findMany({
              where: { ...taskWhere, NOT: { assigneeId: principal.userId } },
              include: { contact: true, assignee: true },
              orderBy: { priority: "desc" },
              take: 10,
            })
          : Promise.resolve([]),
        readsPayments
          ? prisma.paymentRequest.findMany({
              where: {
                ...paymentWhere,
                status: approvesPayments
                  ? { in: ["pending_approval", "needs_info"] }
                  : { in: ["draft", "pending_approval", "needs_info"] },
              },
              orderBy: { createdAt: "desc" },
              take: 10,
            })
          : Promise.resolve([]),
        submitsPayments && !approvesPayments
          ? prisma.paymentRequest.count({
              where: { ...paymentWhere, status: "needs_info" },
            })
          : Promise.resolve(0),
        approvesPayments
          ? prisma.paymentRequest.count({
              where: { ...paymentWhere, status: { in: ["pending_approval", "needs_info"] } },
            })
          : Promise.resolve(0),
        showOthers
          ? prisma.task.count({ where: { ...taskWhere, NOT: { assigneeId: principal.userId } } })
          : Promise.resolve(0),
      ]);

    const lastSync = accounts.reduce<Date | null>((latest, account) => {
      if (!account.lastSyncedAt) return latest;
      if (!latest || account.lastSyncedAt > latest) return account.lastSyncedAt;
      return latest;
    }, null);

    const paymentMode = approvesPayments ? "approve" : submitsPayments ? "submit" : "read";
    const queue = [
      ...payments.map((payment) => {
        const needsInfo = payment.status === "needs_info";
        if (paymentMode === "approve") {
          return {
            id: payment.id,
            tabs: ["mine", "today", "all"],
            title: payment.title,
            detail: `${payment.number} · ${needsInfo ? "נדרשת השלמה" : "ממתין לאישור"}`,
            amount: moneyJson(payment.amount),
            action: "בדיקה ואישור",
            href: `/payments/${payment.id}`,
          };
        }
        if (paymentMode === "submit") {
          return {
            id: payment.id,
            tabs: needsInfo ? ["mine", "today", "all"] : ["all"],
            title: payment.title,
            detail: `${payment.number} · ${needsInfo ? "נדרש ממך" : "ממתין לאישור"}`,
            amount: moneyJson(payment.amount),
            action: needsInfo ? "השלמה" : "פתיחת הבקשה",
            href: `/payments/${payment.id}`,
          };
        }
        return {
          id: payment.id,
          tabs: ["all"],
          title: payment.title,
          detail: payment.number,
          amount: moneyJson(payment.amount),
          action: "צפייה",
          href: `/payments/${payment.id}`,
        };
      }),
      ...myTasks.map((task) => ({
        id: task.id,
        tabs: task.dueAt && task.dueAt < new Date() ? ["mine", "overdue", "all"] : ["mine", "today", "all"],
        title: task.title,
        detail: task.contact?.displayName ?? task.type,
        amount: moneyJson(task.amount),
        action: "פתיחת המשימה",
        href: `/tasks/${task.id}`,
      })),
      ...otherTasks.map((task) => ({
        id: task.id,
        tabs: task.dueAt && task.dueAt < new Date() ? ["overdue", "all"] : ["all"],
        title: task.title,
        detail: task.assignee?.nameHe ? `אצל ${task.assignee.nameHe}` : "חסר אחראי",
        amount: moneyJson(task.amount),
        action: "לתיבת המשימות",
        href: `/tasks/${task.id}`,
      })),
    ];

    return json({
      bankSyncedAt: lastSync,
      bankConnected: Boolean(lastSync),
      showOthers,
      balances: accounts.map((account) => ({
        id: account.id,
        labelHe: account.labelHe,
        currency: account.currency,
        currentBalance: account.lastSyncedAt ? account.currentBalance : null,
        balanceAsOf: account.lastSyncedAt ? account.balanceAsOf : null,
      })),
      openTasks,
      overdueTasks,
      drafts,
      pendingCollections: staleDonors,
      awaitingMine: decisions,
      needsMe,
      missingOthers,
      awaitingUpdate: drafts.length,
      queue,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
