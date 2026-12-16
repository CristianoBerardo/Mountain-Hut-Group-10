import { getEmailConfiguration } from "../config/emailClient";
import { ReservationEmailDetails } from "../models/dto/ReservationEmailDTO";

export type EmailCopies = {
  cc?: string | string[];
  bcc?: string | string[];
};

export async function sendEmail(
  to: string,
  subject: string,
  text: string,
  copies: EmailCopies = {},
) {
  const { client, sender } = getEmailConfiguration();
  return client.sendMail({
    from: { name: "Mountain Hut", address: sender },
    to,
    subject,
    text,
    cc: copies.cc,
    bcc: copies.bcc,
  });
}

export async function sendReservationConfirmation(
  to: string,
  details: ReservationEmailDetails,
): Promise<void> {
  const subject = `Mountain Hut - Reservation Confirmed (#${details.reservationId.slice(0, 8)})`;
  const text = buildConfirmationText(details);
  const html = buildConfirmationHtml(details);

  const { client, sender } = getEmailConfiguration();
  await client.sendMail({
    from: { name: "Mountain Hut", address: sender },
    to,
    subject,
    text,
    html,
  });
}

export async function sendReservationUpdate(
  to: string,
  details: ReservationEmailDetails,
): Promise<void> {
  const subject = `Mountain Hut - Reservation Updated (#${details.reservationId.slice(0, 8)})`;
  const text = buildUpdateText(details);
  const html = buildUpdateHtml(details);

  const { client, sender } = getEmailConfiguration();
  await client.sendMail({
    from: { name: "Mountain Hut", address: sender },
    to,
    subject,
    text,
    html,
  });
}

export interface PasswordResetEmailDetails {
  name?: string;
  resetUrl: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function sendPasswordResetEmail(
  to: string,
  details: PasswordResetEmailDetails,
): Promise<void> {
  const subject = "Mountain Hut - Reset Your Password";
  const text = buildPasswordResetText(details);
  const html = buildPasswordResetHtml(details);

  const { client, sender } = getEmailConfiguration();
  await client.sendMail({
    from: { name: "Mountain Hut", address: sender },
    to,
    subject,
    text,
    html,
  });
}

function buildPasswordResetText(d: PasswordResetEmailDetails): string {
  const greeting = d.name?.trim() ? `Dear ${d.name.trim()},` : "Hello,";

  return [
    greeting,
    "",
    "We received a request to reset the password for your Mountain Hut account.",
    "Open the link below to set a new password (valid for 24 hours):",
    "",
    d.resetUrl,
    "",
    "If you did not request a password reset, you can safely ignore this email.",
    "",
    "Mountain Hut Team",
  ].join("\n");
}

function buildPasswordResetHtml(d: PasswordResetEmailDetails): string {
  const greeting = d.name?.trim()
    ? `Dear <strong>${escapeHtml(d.name.trim())}</strong>,`
    : "Hello,";
  const safeUrl = escapeHtml(d.resetUrl);

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e8e9df; border-radius: 8px; background-color: #ffffff; color: #23332c;">
      <h2 style="color: #315440; margin-top: 0;">🏔️ Mountain Hut - Reset Your Password</h2>
      <p>${greeting}</p>
      <p>We received a request to reset the password for your Mountain Hut account.</p>
      <p style="margin: 24px 0;">
        <a href="${safeUrl}" style="display: inline-block; padding: 12px 24px; background-color: #315440; color: #ffffff; text-decoration: none; border-radius: 5px; font-weight: bold;">
          Reset Password
        </a>
      </p>
      <p style="font-size: 13px; color: #4a5568;">
        Or copy and paste this link into your browser:<br />
        <a href="${safeUrl}" style="color: #315440; word-break: break-all;">${safeUrl}</a>
      </p>
      <p style="font-size: 13px; color: #718096;">
        ⏱️ <em>This link is valid for <strong>24 hours</strong> and can only be used once.</em>
      </p>
      <p style="font-size: 13px; color: #718096;">
        If you did not request this reset, you can safely ignore this email.
      </p>
      <p style="color: #4a5568; font-weight: bold;">Mountain Hut Staff</p>
    </div>
  `;
}

function buildConfirmationText(d: ReservationEmailDetails): string {
  const tableList = d.tables
    .map((t) => `- Table ${t.tableNumber} (${t.seatsAssigned} seats)`)
    .join("\n");

  return [
    `Dear ${d.hikerName}${d.hikerSurname ? " " + d.hikerSurname : ""},`,
    "",
    "Your reservation at Mountain Hut is CONFIRMED!",
    "",
    `Reservation Reference: ${d.reservationId}`,
    `Date: ${d.date}`,
    `Time: ${d.startsAt} - ${d.endsAt}`,
    `Guests: ${d.partySize}`,
    "Assigned Table(s):",
    tableList,
    "",
    "Please note: reservations can be cancelled or modified up to 2 hours before the service time.",
    "",
    "We look forward to welcoming you to the hut!",
    "Mountain Hut Team",
  ].join("\n");
}

function buildConfirmationHtml(d: ReservationEmailDetails): string {
  const tableRows = d.tables
    .map(
      (t) =>
        `<li><strong>Table ${t.tableNumber}</strong>: ${t.seatsAssigned} seat(s)</li>`,
    )
    .join("");

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #2b6cb0; margin-top: 0;">🏔️ Mountain Hut - Reservation Confirmed</h2>
      <p>Dear <strong>${d.hikerName}</strong>,</p>
      <p>We are pleased to inform you that your table reservation has been successfully confirmed.</p>
      
      <div style="background-color: #f7fafc; padding: 15px; border-radius: 6px; margin: 20px 0;">
        <p style="margin: 5px 0;"><strong>Reference ID:</strong> <span style="font-family: monospace;">${d.reservationId}</span></p>
        <p style="margin: 5px 0;"><strong>Date:</strong> ${d.date}</p>
        <p style="margin: 5px 0;"><strong>Time:</strong> ${d.startsAt} - ${d.endsAt}</p>
        <p style="margin: 5px 0;"><strong>Guests:</strong> ${d.partySize} person(s)</p>
        <p style="margin: 5px 0;"><strong>Assigned Tables:</strong></p>
        <ul style="margin: 5px 0; padding-left: 20px;">
          ${tableRows}
        </ul>
      </div>

      <p style="font-size: 13px; color: #718096;">
        ⚠️ <em>Reminder: modifications and cancellations are allowed up to 2 hours prior to your slot time.</em>
      </p>
      <p>We look forward to seeing you at the hut!</p>
      <p style="color: #4a5568; font-weight: bold;">Mountain Hut Staff</p>
    </div>
  `;
}

function buildUpdateText(d: ReservationEmailDetails): string {
  const tableList = d.tables
    .map((t) => `- Table ${t.tableNumber} (${t.seatsAssigned} seats)`)
    .join("\n");

  return [
    `Dear ${d.hikerName}${d.hikerSurname ? " " + d.hikerSurname : ""},`,
    "",
    "Your reservation at Mountain Hut has been UPDATED.",
    "",
    `Reservation Reference: ${d.reservationId}`,
    `Date: ${d.date}`,
    `Time: ${d.startsAt} - ${d.endsAt}`,
    `Guests: ${d.partySize}`,
    "Assigned Table(s):",
    tableList,
    "",
    "Please note: reservations can be modified or cancelled up to 48 hours before the service time.",
    "",
    "We look forward to welcoming you to the hut!",
    "Mountain Hut Team",
  ].join("\n");
}

function buildUpdateHtml(d: ReservationEmailDetails): string {
  const tableRows = d.tables
    .map(
      (t) =>
        `<li><strong>Table ${t.tableNumber}</strong>: ${t.seatsAssigned} seat(s)</li>`,
    )
    .join("");

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #2b6cb0; margin-top: 0;">🏔️ Mountain Hut - Reservation Updated</h2>
      <p>Dear <strong>${d.hikerName}</strong>,</p>
      <p>We are writing to confirm that your reservation has been successfully updated.</p>

      <div style="background-color: #f7fafc; padding: 15px; border-radius: 6px; margin: 20px 0;">
        <p style="margin: 5px 0;"><strong>Reference ID:</strong> <span style="font-family: monospace;">${d.reservationId}</span></p>
        <p style="margin: 5px 0;"><strong>Date:</strong> ${d.date}</p>
        <p style="margin: 5px 0;"><strong>Time:</strong> ${d.startsAt} - ${d.endsAt}</p>
        <p style="margin: 5px 0;"><strong>Guests:</strong> ${d.partySize} person(s)</p>
        <p style="margin: 5px 0;"><strong>Assigned Tables:</strong></p>
        <ul style="margin: 5px 0; padding-left: 20px;">
          ${tableRows}
        </ul>
      </div>

      <p style="font-size: 13px; color: #718096;">
        ⚠️ <em>Reminder: further modifications and cancellations are allowed up to 48 hours prior to your slot time.</em>
      </p>
      <p>We look forward to seeing you at the hut!</p>
      <p style="color: #4a5568; font-weight: bold;">Mountain Hut Staff</p>
    </div>
  `;
}
