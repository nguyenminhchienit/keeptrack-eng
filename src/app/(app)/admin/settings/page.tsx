import { format } from "date-fns";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/dal/context";
import { getRegistrationSettings } from "@/features/admin/settings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { RegistrationSettingsForm } from "@/components/admin/settings-form";

export const metadata = { title: "System Settings" };

export default async function AdminSettingsPage() {
  await requireAdmin();
  const [registration, emails, audits] = await Promise.all([
    getRegistrationSettings(),
    db.emailLog.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 40, include: { actor: { select: { email: true } } } }),
  ]);
  const smtp = Boolean(process.env.SMTP_HOST);
  return (
    <div>
      <PageHeader title="System Settings" description="Registration policy, outgoing email and the administrative audit trail." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Registration & sign-in</CardTitle>
            <CardDescription>Applies to all new and existing learners</CardDescription>
          </CardHeader>
          <CardContent>
            <RegistrationSettingsForm initial={registration} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Email delivery</CardTitle>
            <CardDescription>
              {smtp ? (
                <>SMTP is configured ({process.env.SMTP_HOST}).</>
              ) : (
                <>No SMTP server configured — emails are written to this log and the server console (development mode). Set SMTP_* in .env to deliver.</>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="max-h-96 space-y-2 overflow-y-auto">
            {emails.length === 0 && <p className="text-sm text-muted-foreground">No emails sent yet.</p>}
            {emails.map((m) => (
              <details key={m.id} className="rounded-lg border px-3 py-2 text-sm">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{m.subject}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {m.to} · {format(m.createdAt, "MMM d, HH:mm")}
                    </span>
                  </span>
                  <Badge variant={m.delivered ? "success" : "outline"}>{m.delivered ? "sent" : "logged"}</Badge>
                </summary>
                <pre className="mt-2 whitespace-pre-wrap break-all rounded bg-muted p-2 font-mono text-[11px]">{m.body}</pre>
              </details>
            ))}
          </CardContent>
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Audit log</CardTitle>
          <CardDescription>Most recent administrative actions</CardDescription>
        </CardHeader>
        <CardContent>
          {audits.length === 0 ? (
            <p className="text-sm text-muted-foreground">No administrative actions recorded yet.</p>
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>When</TH>
                  <TH>Actor</TH>
                  <TH>Action</TH>
                  <TH className="hidden md:table-cell">Details</TH>
                </TR>
              </THead>
              <TBody>
                {audits.map((a) => (
                  <TR key={a.id}>
                    <TD className="whitespace-nowrap text-xs text-muted-foreground">{format(a.createdAt, "MMM d, HH:mm")}</TD>
                    <TD className="text-xs">{a.actor?.email ?? "System"}</TD>
                    <TD>
                      <Badge variant="secondary" className="font-mono">
                        {a.action}
                      </Badge>
                    </TD>
                    <TD className="hidden max-w-md truncate font-mono text-[11px] text-muted-foreground md:table-cell" title={a.details ?? undefined}>
                      {a.details ?? "—"}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
