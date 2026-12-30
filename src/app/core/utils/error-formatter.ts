import { HttpErrorResponse } from '@angular/common/http';
import { ApiErrorResponse } from '../models/auth.models';
import { formatInr } from './currency';

/**
 * Formats backend INR numbers nicely when translating technical messages.
 */
function formatInrString(raw: string): string {
  const formatted = formatInr(raw);
  return formatted === '—' ? `₹${raw}` : formatted;
}

/**
 * Translates raw backend or technical strings (enum names, key=value logs) into clean business English.
 */
export function humanizeTechnicalCopy(rawText: string): string {
  let msg = rawText.trim();
  if (!msg) {
    return msg;
  }

  // Legacy/technical stock shortfall strings: "Insufficient stock for SKU X: available=Y, requested=Z"
  const stockLegacyMatch = msg.match(
    /Insufficient stock for SKU\s+([A-Za-z0-9_-]+):\s*available=(-?\d+),\s*requested=(\d+)/i,
  );
  if (stockLegacyMatch) {
    return `Not enough stock for item ${stockLegacyMatch[1]}: only ${stockLegacyMatch[2]} available, but ${stockLegacyMatch[3]} requested.`;
  }

  // Legacy/technical B2B exposure string: "B2B credit limit exceeded: openExposure=..., orderNetPayable=..., creditLimit=..."
  const creditLegacyMatch = msg.match(
    /openExposure=([0-9.]+),\s*orderNetPayable=([0-9.]+),\s*creditLimit=([0-9.]+)/i,
  );
  if (creditLegacyMatch) {
    return `Credit limit exceeded. Current open balance is ${formatInrString(creditLegacyMatch[1])} and this order adds ${formatInrString(creditLegacyMatch[2])}, exceeding the ${formatInrString(creditLegacyMatch[3])} credit limit.`;
  }

  // Replace raw policy/enum tokens in any remaining user-facing messages cleanly
  msg = msg
    .replace(/\bPENDING_APPROVAL\b/g, 'Pending Approval')
    .replace(/\bAUTO_APPROVED\b/g, 'Auto-Approved')
    .replace(/\bAPPROVED\b/g, 'Approved')
    .replace(/\bREJECTED\b/g, 'Rejected')
    .replace(/\bCANCELLED\b/g, 'Cancelled')
    .replace(/\bRISKY_VENDOR\b/g, 'High-risk supplier')
    .replace(/\bPRICE_SPIKE\b/g, 'Price increase above baseline')
    .replace(/\bPO_LIMIT_EXCEEDED\b/g, 'Order total above approval limit')
    .replace(/\bDISCOUNT_CAP_EXCEEDED\b/g, 'Discount exceeds policy limit')
    .replace(/\bHIGH_RISK\b/g, 'High-Risk Supplier')
    .replace(/\bSHOP_PICKUP\b/g, 'Shop Pickup')
    .replace(/\bLOCAL_DELIVERY\b/g, 'Local Delivery');

  return msg;
}

/**
 * Shared HTTP error formatter producing clean, non-technical customer/operator messages.
 */
export function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof HttpErrorResponse) {
    // [CHANGE START] Friendly message when backend service is down or returns 5xx / Internal Server Error
    if (err.status === 0 || err.status >= 500) {
      return 'This service is currently unavailable or under maintenance. Please try again in a moment.';
    }
    // [CHANGE END]

    const body = err.error as Partial<ApiErrorResponse> | null;
    const rawMsg =
      body && typeof body.message === 'string' && body.message.trim().length > 0
        ? body.message.trim()
        : '';

    // [CHANGE START] Catch raw "Internal Server Error" string in body.message
    if (/^internal server error$/i.test(rawMsg)) {
      return 'This service is currently unavailable or under maintenance. Please try again in a moment.';
    }
    // [CHANGE END]
    const errorCode =
      body && typeof body.errorCode === 'string' ? body.errorCode.trim().toUpperCase() : '';

    if (errorCode === 'SELF_APPROVAL_FORBIDDEN') {
      return 'Dual-control rule: you cannot approve or reject an order that you submitted yourself.';
    }
    if (errorCode === 'OPTIMISTIC_LOCK_CONFLICT') {
      return 'Another team member updated this record just now. Please reload and try again.';
    }
    if (errorCode === 'UNAUTHORIZED' || err.status === 401) {
      return rawMsg ? humanizeTechnicalCopy(rawMsg) : 'Invalid credentials or expired session.';
    }

    if (rawMsg) {
      if (body?.fieldErrors && Object.keys(body.fieldErrors).length > 0) {
        const firstFieldMsg = Object.values(body.fieldErrors)[0];
        if (firstFieldMsg) {
          return humanizeTechnicalCopy(`${rawMsg} (${firstFieldMsg})`);
        }
      }
      return humanizeTechnicalCopy(rawMsg);
    }

    if (err.status === 403) {
      return 'You do not have permission to perform this action.';
    }
  }

  return fallback;
}
