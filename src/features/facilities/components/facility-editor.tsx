import { revalidateLogic, useStore } from '@tanstack/react-form';
import type { QueryClient } from '@tanstack/react-query';
import { BuildingIcon, InfoIcon, Loader2Icon } from 'lucide-react';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorAlert } from '@/components/display/dialog-parts';
import { DiscardChangesDialog } from '@/components/display/discard-changes-dialog';
import { useAppForm } from '@/components/form/form';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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
import { FACILITY_EDITOR_LOOKUPS } from '@/features/facilities/components/facility-editor-lookups';
import { InformationFields } from '@/features/facilities/components/facility-information-fields';
import { ProgramsFields } from '@/features/facilities/components/facility-programs-fields';
import {
  FACILITY_FIELD_ERRORS,
  type FacilityFormValues,
  type FacilityTab,
  facilityFormSchema,
  isManagedExternally,
  tabWithFirstError,
} from '@/features/facilities/lib/facility-form';
import type { Facility } from '@/features/reference-data/lib/types';
import { useCardLayout } from '@/hooks/use-card-view';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { useSessionMutation } from '@/hooks/use-session-mutation';
import { apiErrorText, fieldErrorFor } from '@/lib/api-error';
import { reportApiError } from '@/lib/report-error';
import { revealField } from '@/lib/reveal-field';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

export { FACILITY_EDITOR_LOOKUPS } from '@/features/facilities/components/facility-editor-lookups';

export { FacilityEditorSkeleton } from '@/features/facilities/components/facility-editor-skeleton';

export function prefetchFacilityEditorLookups(queryClient: QueryClient) {
  const { types, zones, operators, programs } = FACILITY_EDITOR_LOOKUPS;
  queryClient.prefetchQuery(types);
  queryClient.prefetchQuery(zones);
  queryClient.prefetchQuery(operators);
  queryClient.prefetchQuery(programs);
}

const FORM_ID = 'facility-form';

type FacilityEditorProps = {
  initialValues: FacilityFormValues;
  saved?: Facility | undefined;
  tab: FacilityTab;
  onTabChange: (tab: FacilityTab) => void;
  title: string;
  description: string;
  submitLabel: string;
  discardDescription: string;
  save: (values: FacilityFormValues) => Promise<Facility>;
  onSaved: (saved: Facility) => void;
  onCancel: () => void;
};

function useFacilityForm(
  initialValues: FacilityFormValues,
  schema: ReturnType<typeof facilityFormSchema>,
  onSubmit: (values: FacilityFormValues) => Promise<unknown>,
  onInvalid: (fieldNames: string[]) => void,
) {
  return useAppForm({
    defaultValues: initialValues,
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    validators: { onDynamic: schema },
    onSubmit: ({ value }) => onSubmit(value),
    onSubmitInvalid: ({ formApi }) =>
      onInvalid(
        Object.entries(formApi.state.fieldMeta)
          .filter(([, meta]) => (meta?.errors.length ?? 0) > 0)
          .map(([name]) => name),
      ),
  });
}

export type FacilityForm = ReturnType<typeof useFacilityForm>;

function focusFirstError(container: HTMLElement | null, cards: boolean) {
  requestAnimationFrame(() => {
    const target = container?.querySelector<HTMLElement>(
      '[role="tabpanel"]:not([hidden]) [aria-invalid="true"]',
    );
    if (target) revealField(target, cards);
  });
}

export function FacilityEditor({
  initialValues,
  saved,
  tab,
  onTabChange,
  title,
  description,
  submitLabel,
  discardDescription,
  save,
  onSaved,
  onCancel,
}: FacilityEditorProps) {
  const { t } = useTranslation();
  const [refused, setRefused] = useState<string[]>([]);
  const locked = saved ? isManagedExternally(saved) : false;
  const editing = Boolean(saved);
  const schema = useMemo(
    () => facilityFormSchema(refused, { goLiveDateRequired: editing, locked }),
    [refused, editing, locked],
  );
  const tabs = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const { measure, cards } = useCardLayout<HTMLDivElement>();

  const mutation = useSessionMutation({
    mutationFn: save,
    onSuccess: (facility) => {
      leaving.current = true;
      onSaved(facility);
    },
    onError: (error, values) => {
      reportApiError(error);
      if (!fieldErrorFor(error, FACILITY_FIELD_ERRORS)) return;
      setRefused((codes) => [...codes, values.code]);
      onTabChange('information');
    },
  });

  const form = useFacilityForm(
    initialValues,
    schema,
    (values) => mutation.mutateAsync(values).catch(() => undefined),
    (fieldNames) => {
      const errorTab = tabWithFirstError(fieldNames);
      if (errorTab) onTabChange(errorTab);
      focusFirstError(tabs.current, cards);
    },
  );

  const revealRefused = useEffectEvent(() => focusFirstError(tabs.current, cards));
  useEffect(() => {
    if (refused.length === 0) return;
    void form.validate('change');
    revealRefused();
  }, [refused, form]);

  const changed = useStore(form.store, (state) => !state.isDefaultValue);
  const programCount = useStore(form.store, (state) => state.values.programs.length);
  const guard = useDiscardGuard(changed, { allowLeave: () => leaving.current });

  return (
    <>
      <Workspace width="narrow">
        <WorkspaceHeader>
          <WorkspaceHeading>
            <WorkspaceIcon>
              <BuildingIcon />
            </WorkspaceIcon>
            <WorkspaceTitle>{title}</WorkspaceTitle>
            <WorkspaceDescription>{description}</WorkspaceDescription>
          </WorkspaceHeading>
        </WorkspaceHeader>
        <WorkspaceContent>
          <div
            className="flex flex-col gap-4 @4xl/main:gap-6"
            inert={mutation.isPending}
            ref={tabs}
          >
            {locked && (
              <Alert variant="info">
                <InfoIcon />
                <AlertTitle>{t('facilities.form.managed-externally-title')}</AlertTitle>
                <AlertDescription>{t('facilities.form.managed-externally')}</AlertDescription>
              </Alert>
            )}
            {mutation.isError && !fieldErrorFor(mutation.error, FACILITY_FIELD_ERRORS) && (
              <ErrorAlert
                description={apiErrorText(mutation.error, 'error.description', t, {
                  write: true,
                })}
                title={t('facilities.form.save-error-title')}
              />
            )}
            <div ref={measure}>
              <Tabs
                onValueChange={(value: FacilityTab) => onTabChange(value)}
                spacing="page"
                value={tab}
              >
                <TabsList
                  aria-label={t('facilities.form.tabs-label')}
                  data-tour={TOUR_ANCHORS.editorTabs}
                  size="lg"
                >
                  <TabsTrigger value="information">{t('facilities.form.information')}</TabsTrigger>
                  <TabsTrigger value="programs">
                    {t('facilities.form.programs')}
                    <Badge variant="secondary">{programCount}</Badge>
                  </TabsTrigger>
                </TabsList>
                <TabsContent keepMounted value="information">
                  <form
                    id={FORM_ID}
                    noValidate
                    onSubmit={(event) => {
                      event.preventDefault();
                      void form.handleSubmit();
                    }}
                  >
                    <InformationFields form={form} locked={locked} saved={saved} />
                  </form>
                </TabsContent>
                <TabsContent keepMounted value="programs">
                  <ProgramsFields cards={cards} form={form} />
                </TabsContent>
              </Tabs>
            </div>
          </div>
          <DiscardChangesDialog description={discardDescription} {...guard.dialog} />
        </WorkspaceContent>
      </Workspace>
      <WorkspaceFooter width="narrow">
        <Button disabled={mutation.isPending} onClick={onCancel} size="lg" variant="outline">
          {t('facilities.form.cancel')}
        </Button>
        <Button
          data-tour={TOUR_ANCHORS.editorActions}
          disabled={mutation.isPending}
          form={FORM_ID}
          size="lg"
          type="submit"
        >
          {mutation.isPending && <Loader2Icon className="animate-spin" data-icon="inline-start" />}
          {submitLabel}
        </Button>
      </WorkspaceFooter>
    </>
  );
}
