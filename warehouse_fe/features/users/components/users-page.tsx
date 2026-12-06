'use client';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { Card } from '@/components/ui/card';

import { type UsersView, DEFAULT_PAGINATION, USERS_VIEW, PERMISSION } from '@/constants';

import { PageHeading } from '@/components/common/page-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { FilterBar } from '@/components/common/filter-bar';
import { Button } from '@/components/ui/button';
import { CreateDialog } from '@/features/users/components/create-dialog';
import { UserActionDialog } from '@/features/users/components/user-action-dialog';
import { RoleEditorDialog } from '@/features/users/components/role-editor-dialog';
import { RolePermissions } from '@/features/users/components/role-permissions';
import { RolePermissionsLoading } from '@/features/users/components/role-permissions-loading';
import { UserTable } from '@/features/users/components/user-table';
import { useUsersPage } from '@/features/users/hooks/use-users-page';
import { Plus, RefreshCw } from 'lucide-react';
import { Suspense } from 'react';

export function UsersPage({ view = USERS_VIEW.USERS }: { view?: UsersView }) {
  const {
    can,
    canManage,
    t,
    users,
    roles,
    permissions,
    warehouses,
    query,
    setQuery,
    page,
    setPage,
    pageSize,
    setPageSize,
    total,
    loading,
    error,
    createOpen,
    setCreateOpen,
    selected,
    setSelected,
    selectedRoleCode,
    setSelectedRoleCode,
    roleEditorOpen,
    setRoleEditorOpen,
    editingRole,
    openCreateRole,
    openEditRole,
    handleRoleSaved,
    notice,
    load,
  } = useUsersPage(view);
  return (
    <>
      <PageHeading
        eyebrow="Quản trị"
        title={view === USERS_VIEW.USERS ? 'Quản lý người dùng' : 'Vai trò & phân quyền'}
        description={
          view === USERS_VIEW.USERS
            ? 'Tạo tài khoản và quản lý vai trò áp dụng cho từng kho hoặc toàn hệ thống.'
            : 'Tạo vai trò và quản lý các quyền được cấp trong hệ thống.'
        }
        action={
          view === USERS_VIEW.USERS ? (
            <PrimaryButton
              className="w-full sm:w-auto"
              disabled={!can(PERMISSION.USER.CREATE)}
              title={!can(PERMISSION.USER.CREATE) ? 'Bạn chưa có quyền tạo người dùng' : undefined}
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-4" /> {t('Thêm người dùng')}
            </PrimaryButton>
          ) : can(PERMISSION.USER.READ) &&
            can(PERMISSION.USER.CREATE) &&
            can(PERMISSION.USER.UPDATE) ? (
            <PrimaryButton
              className="w-full sm:w-auto"
              disabled={loading || Boolean(error)}
              onClick={openCreateRole}
            >
              <Plus className="size-4" /> Thêm vai trò
            </PrimaryButton>
          ) : undefined
        }
      />
      {view === USERS_VIEW.PERMISSIONS && !can(PERMISSION.USER.READ) && (
        <Card as="p" className="mb-4 px-4 py-3 text-sm text-[#647068]">
          Bạn chưa có quyền xem vai trò và ma trận phân quyền.
        </Card>
      )}
      {view === USERS_VIEW.PERMISSIONS && notice && <WorkflowFeedback success={notice} />}
      {view === USERS_VIEW.PERMISSIONS && error && (
        <Card
          role="alert"
          surface="theme"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm text-foreground"
        >
          <div>
            <p className="font-semibold">Không thể tải vai trò và quyền</p>
            <p className="mt-1 text-muted-foreground">{error}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => void load()}
            className="inline-flex items-center gap-2 text-primary focus-visible:outline-2 focus-visible:outline-ring"
          >
            <RefreshCw aria-hidden="true" className="size-4" /> Thử lại
          </Button>
        </Card>
      )}
      {view === USERS_VIEW.USERS ? (
        <>
          {!can(PERMISSION.USER.READ) && (
            <Card as="p" className="mb-4 px-4 py-3 text-sm text-[#647068]">
              Bạn chưa có quyền xem danh sách người dùng.
            </Card>
          )}
          <FilterBar
            query={query}
            onQueryChange={(value) => {
              setPage(DEFAULT_PAGINATION.PAGE);
              setQuery(value);
            }}
            placeholder="Tìm tên, email hoặc số điện thoại…"
            resultCount={total}
          />
          {error && <WorkflowFeedback error={error} />}
          <UserTable
            items={users}
            loading={loading}
            total={total}
            page={page}
            pageSize={pageSize}
            canView={can(PERMISSION.USER.READ)}
            canUpdate={(user) => canManage(PERMISSION.USER.UPDATE, user)}
            canDelete={(user) => canManage(PERMISSION.USER.DELETE, user)}
            onAction={(user, action) => setSelected({ user, action })}
            onPageChange={setPage}
            onPageSizeChange={(value) => {
              setPage(DEFAULT_PAGINATION.PAGE);
              setPageSize(value);
            }}
          />
          <CreateDialog
            open={createOpen}
            roles={roles.filter((role) => role.isActive)}
            warehouses={warehouses}
            onOpenChange={setCreateOpen}
            onSaved={() => void load()}
          />
          <UserActionDialog
            selection={selected}
            roles={roles}
            warehouses={warehouses}
            onClose={() => setSelected(null)}
            onSaved={() => void load()}
          />
        </>
      ) : (
        <>
          {can(PERMISSION.USER.READ) && !error && (
            <Suspense fallback={<RolePermissionsLoading />}>
              <RolePermissions
                roles={roles}
                permissions={permissions}
                selectedCode={selectedRoleCode}
                onSelectRole={setSelectedRoleCode}
                onEditRole={openEditRole}
                canUpdate={can(PERMISSION.USER.UPDATE)}
                loading={loading}
              />
            </Suspense>
          )}
          <RoleEditorDialog
            open={roleEditorOpen}
            role={editingRole}
            permissions={permissions}
            onOpenChange={setRoleEditorOpen}
            onSaved={handleRoleSaved}
            onRefresh={load}
          />
        </>
      )}
    </>
  );
}
