"use client";

import { createPortal } from "react-dom";
import type { ApiChallan } from "./challan-api";
import { compactPngPreview, noSignatureStampId } from "../admin/signature-stamp";
import { displayDate, type ChallanStamp } from "./challan-model";

function challanStamp(saved: string, stamps: ChallanStamp[]) {
  const stampId = saved.trim();
  if (stampId === noSignatureStampId) return undefined;
  const match = stampId ? stamps.find((candidate) => candidate.id === stampId) : undefined;
  if (match) return match;
  if (stampId) return undefined;
  return stamps.find((candidate) => candidate.isDefault);
}

/** The printable challan; shown only while the browser print dialog is open. */
export function ChallanPrintout({ challan, stamps }: { challan: ApiChallan; stamps: ChallanStamp[] }) {
  const stamp = challanStamp(challan.signatory.stamp, stamps);
  const facts: Array<[string, string]> = [
    ["Challan number", challan.code],
    ["Date", displayDate(challan.challanDate)],
    ["Tax invoice", `${challan.taxInvoice.code} (${displayDate(challan.taxInvoice.date)})`],
    ["Customer", challan.customerName],
    ["Billing address", challan.billingAddress],
    ["Shipping address", challan.shippingAddress],
    ["Contact", [challan.contactPerson, challan.contactMobile].filter(Boolean).join(" · ")],
    ["Dispatched through", challan.dispatchedThrough],
    ["Destination", challan.destination],
    ["Tracking number", challan.trackingNumber],
  ];
  return createPortal(
    <article className="challan-printout">
      <header>
        <strong>{challan.sender.name}</strong>
        <div>{challan.sender.businessType}</div>
        <div>{challan.sender.address}</div>
        <div>{challan.sender.phone}</div>
      </header>
      <h1>Delivery challan</h1>
      <dl>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "—"}</dd>
          </div>
        ))}
      </dl>
      <table>
        <thead>
          <tr>
            <th>Order / memo no.</th>
            <th>Date</th>
            <th>Quantity</th>
            <th>Item name</th>
            <th>Device no.</th>
            <th>Manufacturing date</th>
            <th>Warranty period</th>
            <th>HSN code</th>
          </tr>
        </thead>
        <tbody>
          {challan.items.map((item, index) => (
            <tr key={`${item.name}-${index}`}>
              <td>{item.orderMemoNumber || "—"}</td>
              <td>{displayDate(item.date)}</td>
              <td>{[item.quantity, item.unit].filter(Boolean).join(" ")}</td>
              <td>{item.name}</td>
              <td>{item.deviceNumber || "—"}</td>
              <td>{displayDate(item.manufacturingDate)}</td>
              <td>{item.warrantyPeriod || "—"}</td>
              <td>{item.hsnCode || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {challan.notes && <p>{challan.notes}</p>}
      <footer>
        <div>
          <strong>{challan.signatory.name}</strong>
          <span>{challan.signatory.title || "Authorized signatory"}</span>
        </div>
        {stamp && <img src={compactPngPreview(stamp.preview)} alt="Signature stamp" />}
      </footer>
    </article>,
    document.body,
  );
}