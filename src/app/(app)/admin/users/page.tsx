import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/rbac/session";
import {
  listAllUsers,
  listAssignableSquads,
  listProjectOptionsForInvite,
  listUserOptions,
} from "@/modules/users/queries";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import {
  UserNameEdit,
  UserRoleSelect,
  UserSquadSelect,
} from "@/components/admin/user-row-controls";
import { UserActiveToggle } from "@/components/admin/user-offboarding";
import { InviteUserButton } from "@/components/admin/invite-user-button";
import { formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Users" };

export default async function UsersAdminPage() {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/dashboard");

  const [users, projectOptions, squads, candidates] = await Promise.all([
    listAllUsers(),
    listProjectOptionsForInvite(),
    listAssignableSquads(),
    // A quién se le puede pasar el trabajo de alguien que se va.
    listUserOptions(),
  ]);

  return (
    <div>
      <PageHeader
        title="Users"
        description="Global roles and account status. Access is restricted to @example.com accounts."
      >
        <InviteUserButton projects={projectOptions} squads={squads} />
      </PageHeader>

      <Table>
        <THead>
          <TR>
            <TH>User</TH>
            <TH>Global role</TH>
            <TH>Squad</TH>
            <TH>Projects</TH>
            <TH>Status</TH>
            <TH>Added</TH>
          </TR>
        </THead>
        <TBody>
          {users.map((u) => {
            const isSelf = u.id === user.id;
            return (
              <TR key={u.id}>
                <TD>
                  <div className="flex items-center gap-2">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-medium text-primary">
                      {(u.name ?? u.email).slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                        <UserNameEdit id={u.id} name={u.name} />
                        {isSelf && (
                          <span className="text-xs text-muted-foreground">(you)</span>
                        )}
                        {u._count.accounts === 0 && (
                          <Badge tone="warning">Never signed in</Badge>
                        )}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                    </div>
                  </div>
                </TD>
                <TD>
                  <UserRoleSelect id={u.id} role={u.role} disabled={isSelf} />
                </TD>
                <TD>
                  <UserSquadSelect id={u.id} squad={u.squad} squads={squads} />
                </TD>
                <TD className="text-muted-foreground">{u._count.memberships}</TD>
                <TD>
                  <UserActiveToggle
                    id={u.id}
                    isActive={u.isActive}
                    personLabel={u.name ?? u.email}
                    candidates={candidates}
                    disabled={isSelf}
                  />
                </TD>
                <TD className="whitespace-nowrap text-muted-foreground">
                  {formatDate(u.createdAt)}
                </TD>
              </TR>
            );
          })}
        </TBody>
      </Table>
    </div>
  );
}
