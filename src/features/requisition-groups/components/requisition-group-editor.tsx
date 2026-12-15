import { revalidateLogic, useStore } from '@tanstack/react-form';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { Loader2Icon, NetworkIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Block } from '@/components/app-shell/skeleton-block';
import { ErrorAlert } from '@/components/display/dialog-parts';
import { DiscardChangesDialog } from '@/components/display/discard-changes-dialog';
import { useAppForm } from '@/components/form/form';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Workspace,
  WorkspaceContent,
  WorkspaceDescription,
  WorkspaceFooter,
  WorkspaceHeader,
  WorkspaceHeading,
  WorkspaceIcon,
  WorkspaceTitle,
} from '@/components/workspace/workspace';
import type { RequisitionGroup } from '@/features/reference-data/lib/types';
import {
  createRequisitionGroup,
  updateRequisitionGroup,
} from '@/features/requisition-groups/api/api';
import {
  GeneralFields,
  GeneralFieldsSkeleton,
} from '@/features/requisition-groups/components/group-general-fields';
import { REQUISITION_GROUP_LOOKUPS } from '@/features/requisition-groups/components/group-lookups';
import {
  MembersFields,
  MembersSkeleton,
} from '@/features/requisition-groups/components/group-member-facilities';
import {
  ProgramSchedulesFields,
  ProgramsSkeleton,
} from '@/features/requisition-groups/components/group-program-schedules';
import type { RequisitionGroupEditorSearch } from '@/features/requisition-groups/lib/members';
import {
  type RequisitionGroupFormValues,
  requisitionGroupFormSchema,
  tabWithFirstError,
  toFormValues,
  toRequisitionGroupBody,
} from '@/features/requisition-groups/lib/requisition-group-form';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText } from '@/lib/api-error';
import { queryKeys } from '@/lib/key-factory';
import { reportApiError } from '@/lib/report-error';
import type { SearchChange } from '@/lib/table-search';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

export { REQUISITION_GROUP_LOOKUPS } from '@/features/requisition-groups/components/group-lookups';

export function prefetchRequisitionGroupLookups(queryClient: QueryClient) {
  queryClient.prefetchQuery(REQUISITION_GROUP_LOOKUPS.nodes);
  queryClient.prefetchQuery(REQUISITION_GROUP_LOOKUPS.programs);
  queryClient.prefetchQuery(REQUISITION_GROUP_LOOKUPS.schedules);
  queryClient.prefetchQuery(REQUISITION_GROUP_LOOKUPS.facilities);
}

const FORM_ID = 'requisition-group-form';

function useGroupForm(
  initialValues: RequisitionGroupFormValues,
  onSubmit: (values: RequisitionGroupFormValues) => Promise<unknown>,
  onInvalid: (fields: string[]) => void,
) {
  return useAppForm({
    defaultValues: initialValues,
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    validators: { onDynamic: requisitionGroupFormSchema },
    onSubmit: ({ value }) => onSubmit(value),
    onSubmitInvalid: ({ formApi }) =>
      onInvalid(
        Object.entries(formApi.state.fieldMeta)
          .filter(([, meta]) => (meta?.errors.length ?? 0) > 0)
          .map(([name]) => name),
      ),
  });
}

export type GroupForm = ReturnType<typeof useGroupForm>;

type EditorProps = {
  saved?: RequisitionGroup;
  readOnly?: boolean;
  title: string;
  description: string;
  search: RequisitionGroupEditorSearch;
  onSearchChange: SearchChange<RequisitionGroupEditorSearch>;
  onCancel: () => void;
  onSaved?: (saved: RequisitionGroup) => void;
};

export function RequisitionGroupEditor({
  saved,
  readOnly = false,
  title,
  description,
  search,
  onSearchChange,
  onCancel,
  onSaved,
}: EditorProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const page = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const [initialValues] = useState(() => toFormValues(saved));
  const mutation = useSessionMutation({
    onError: reportApiError,
    mutationFn: (values: RequisitionGroupFormValues) => {
      const body = toRequisitionGroupBody(values, saved);
      return saved ? updateRequisitionGroup(saved.id, body) : createRequisitionGroup(body);
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.requisitionGroups.list().slice(0, 2),
      });
      queryClient.removeQueries({
        queryKey: queryKeys.requisitionGroups.detail(result.id),
        exact: true,
      });
      leaving.current = true;
      onSaved?.(result);
    },
  });
  const form = useGroupForm(
    initialValues,
    async (values) => {
      await mutation.mutateAsync(values).catch(() => undefined);
    },
    (fields) => {
      const tab = tabWithFirstError(fields);
      if (tab) onSearchChange({ tab: tab === 'facilities' ? tab : undefined }, true);
      requestAnimationFrame(() =>
        page.current?.querySelector<HTMLElement>('[aria-invalid="true"]:not([hidden])')?.focus(),
      );
    },
  );
  return (
    <>
      <Workspace width="narrow">
        <EditorHeader title={title} description={description} />
        <WorkspaceContent>
          <div className="flex flex-col gap-6" inert={mutation.isPending} ref={page}>
            {mutation.isError && (
              <ErrorAlert
                title={t('requisition-groups.form.save-error-title')}
                description={apiErrorText(mutation.error, 'error.description', t, {
                  write: true,
                })}
              />
            )}
            <form
              id={FORM_ID}
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                if (!readOnly) void form.handleSubmit();
              }}
            >
              <GeneralFields form={form} readOnly={readOnly} saved={saved} />
            </form>
            <Tabs
              spacing="page"
              value={search.tab ?? 'programs'}
              onValueChange={(value) =>
                onSearchChange({ tab: value === 'facilities' ? 'facilities' : undefined }, false, {
                  resetScroll: false,
                })
              }
            >
              <EditorTabs />
              <TabsContent keepMounted value="programs">
                <ProgramSchedulesFields form={form} readOnly={readOnly} />
              </TabsContent>
              <TabsContent keepMounted value="facilities">
                <MembersFields
                  form={form}
                  readOnly={readOnly}
                  search={search}
                  onSearchChange={onSearchChange}
                />
              </TabsContent>
            </Tabs>
          </div>
          {!readOnly && (
            <EditorDiscardGuard
              form={form}
              pending={mutation.isPending}
              allowLeave={() => leaving.current}
            />
          )}
        </WorkspaceContent>
      </Workspace>
      <WorkspaceFooter width="narrow">
        <Button disabled={mutation.isPending} size="lg" variant="outline" onClick={onCancel}>
          {t('requisition-groups.form.cancel')}
        </Button>
        {!readOnly && (
          <Button
            data-tour={TOUR_ANCHORS.editorActions}
            disabled={mutation.isPending}
            form={FORM_ID}
            size="lg"
            type="submit"
          >
            {mutation.isPending && (
              <Loader2Icon className="animate-spin" data-icon="inline-start" />
            )}
            {t('requisition-groups.form.save')}
          </Button>
        )}
      </WorkspaceFooter>
    </>
  );
}

function EditorDiscardGuard({
  form,
  pending,
  allowLeave,
}: {
  form: GroupForm;
  pending: boolean;
  allowLeave: () => boolean;
}) {
  const { t } = useTranslation();
  const changed = useStore(form.store, (state) => !state.isDefaultValue);
  const guard = useDiscardGuard(changed, { pending, allowLeave });
  return (
    <DiscardChangesDialog
      description={t('requisition-groups.form.discard-description')}
      {...guard.dialog}
    />
  );
}

function EditorHeader({ title, description }: { title?: string; description: string }) {
  return (
    <WorkspaceHeader>
      <WorkspaceHeading>
        <WorkspaceIcon>
          <NetworkIcon />
        </WorkspaceIcon>
        <WorkspaceTitle>{title ?? <Block className="h-5 w-64 max-w-full" />}</WorkspaceTitle>
        <WorkspaceDescription>{description}</WorkspaceDescription>
      </WorkspaceHeading>
    </WorkspaceHeader>
  );
}

function EditorTabs() {
  const { t } = useTranslation();
  return (
    <TabsList
      aria-label={t('requisition-groups.form.tabs-label')}
      data-tour={TOUR_ANCHORS.editorTabs}
      size="lg"
    >
      <TabsTrigger value="programs">{t('requisition-groups.form.programs')}</TabsTrigger>
      <TabsTrigger value="facilities">{t('requisition-groups.form.facilities')}</TabsTrigger>
    </TabsList>
  );
}

export function RequisitionGroupEditorSkeleton({
  title,
  description,
  readOnly = false,
  search,
}: {
  title?: string;
  description: string;
  readOnly?: boolean;
  search: RequisitionGroupEditorSearch;
}) {
  const { t } = useTranslation();
  const tab = search.tab ?? 'programs';
  return (
    <>
      <Workspace width="narrow">
        <EditorHeader title={title} description={description} />
        <WorkspaceContent>
          <div className="flex flex-col gap-6">
            <GeneralFieldsSkeleton readOnly={readOnly} t={t} />
            <Tabs spacing="page" value={tab}>
              <EditorTabs />
              <TabsContent value={tab}>
                {tab === 'facilities' ? (
                  <MembersSkeleton readOnly={readOnly} search={search} />
                ) : (
                  <ProgramsSkeleton readOnly={readOnly} />
                )}
              </TabsContent>
            </Tabs>
          </div>
        </WorkspaceContent>
      </Workspace>
      <WorkspaceFooter width="narrow">
        <Button disabled size="lg" variant="outline">
          {t('requisition-groups.form.cancel')}
        </Button>
        {!readOnly && (
          <Button disabled size="lg">
            {t('requisition-groups.form.save')}
          </Button>
        )}
      </WorkspaceFooter>
    </>
  );
}
