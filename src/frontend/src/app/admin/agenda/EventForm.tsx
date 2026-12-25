'use client';

import type { ReactNode } from 'react';
import { CONTENT_FORM_ID, ContentForm } from '@/components/admin/editor/ContentForm';
import { ContentEditor } from '@/components/admin/editor/ContentEditor';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import type { Media } from '@/lib/api-types';
import { EVENT_TYPES, VISIBILITIES } from '@/lib/labels';
import type { RichContent } from '@/lib/rich-content';
import type { EventField, EventFormState } from './actions';

interface EventFormProps {
  action: (previous: EventFormState | null, form: FormData) => Promise<EventFormState>;
  initial: EventFormState['values'];
  body: RichContent;
  markdown: string | null;
  library: Media[];
  images: [string, string][];
  places: [string, string][];
  categories: [string, string][];
  autosave: boolean;
  submitLabel: string;
  publication?: ReactNode;
}

const SECTION = 'm-0 flex min-w-0 flex-col gap-4 border-0 p-0';
const LEGEND = 'mb-4 p-0 font-heading text-lg font-bold text-strong';

export function EventForm(props: EventFormProps) {
  return (
    <ContentForm<EventField>
      action={props.action}
      initial={props.initial}
      autosave={props.autosave}
      submitLabel={props.submitLabel}
      publication={props.publication}
      main={({ values, errors }, onChange) => (
        <>
          <Input label="Titre" name="title" defaultValue={values.title} error={errors.title} maxLength={200} autoComplete="off" required />
          <Select
            key={`type-${values.type}`}
            label="Type"
            name="type"
            placeholder="Choisissez un type"
            options={EVENT_TYPES}
            defaultValue={values.type}
            error={errors.type}
            required
          />
          <fieldset className={SECTION}>
            <legend className={LEGEND}>Dates</legend>
            <Checkbox
              id="allDay"
              name="allDay"
              label="Journée entière"
              hint="Sans heure&nbsp;: une bourse sur deux jours, par exemple."
              defaultChecked={Boolean(values.allDay)}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Premier jour" name="startDate" type="date" defaultValue={values.startDate} error={errors.startDate} required />
              <Input
                label="Heure de début"
                name="startTime"
                type="time"
                hint="Sauf pour une journée entière."
                defaultValue={values.startTime}
                error={errors.startTime}
                optional
              />
              <Input
                label="Dernier jour"
                name="endDate"
                type="date"
                hint="Laissez vide pour un seul jour."
                defaultValue={values.endDate}
                error={errors.endDate}
                optional
              />
              <Input label="Heure de fin" name="endTime" type="time" defaultValue={values.endTime} error={errors.endTime} optional />
            </div>
          </fieldset>
          <fieldset className={SECTION}>
            <legend className={LEGEND}>Lieu</legend>
            <Select
              key={`place-${values.placeId}`}
              label="Lieu"
              name="placeId"
              placeholder="Aucun lieu"
              options={props.places}
              defaultValue={values.placeId}
              error={errors.placeId}
              optional
            />
            <p className="m-0 text-sm text-muted">Ou un nouveau lieu, gardé pour les prochains événements&nbsp;:</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Nom du nouveau lieu" name="newPlaceName" defaultValue={values.newPlaceName} error={errors.newPlaceName} maxLength={120} autoComplete="off" optional />
              <Input
                label="Adresse du nouveau lieu"
                name="newPlaceAddress"
                defaultValue={values.newPlaceAddress}
                error={errors.newPlaceAddress}
                maxLength={300}
                autoComplete="off"
                optional
              />
            </div>
          </fieldset>
          <ContentEditor
            label="Description"
            initial={props.body}
            markdown={props.markdown}
            markdownValue={values.bodyMarkdown || undefined}
            library={props.library}
            error={errors.body}
            onChange={onChange}
          />
        </>
      )}
      settings={({ values, errors }) => (
        <>
          <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
            <legend className="mb-2 p-0 text-sm font-bold text-strong">Visibilité</legend>
            {[...VISIBILITIES].map(([value, label]) => (
              <div key={value} className="flex items-start gap-3">
                <input
                  type="radio"
                  id={`visibility-${value}`}
                  name="visibility"
                  value={value}
                  form={CONTENT_FORM_ID}
                  defaultChecked={values.visibility === value}
                  className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-primary"
                />
                <label htmlFor={`visibility-${value}`} className="cursor-pointer font-semibold text-strong">
                  {label}
                </label>
              </div>
            ))}
          </fieldset>
          <Select
            key={`action-${values.actionId}`}
            label="Catégorie"
            name="actionId"
            form={CONTENT_FORM_ID}
            placeholder="Aucune"
            hint="L’action dont il fait partie&nbsp;: il apparaît dans ses prochains rendez-vous."
            options={props.categories}
            defaultValue={values.actionId}
            error={errors.actionId}
            optional
          />
          <Input
            label="Mention"
            name="statusNote"
            form={CONTENT_FORM_ID}
            hint="Exemple&nbsp;: créneaux complets."
            defaultValue={values.statusNote}
            error={errors.statusNote}
            maxLength={120}
            autoComplete="off"
            optional
          />
          <Input
            label="Lien externe"
            name="externalUrl"
            type="url"
            form={CONTENT_FORM_ID}
            hint="Une inscription ou une billetterie, en https://."
            defaultValue={values.externalUrl}
            error={errors.externalUrl}
            maxLength={500}
            optional
          />
          <Select
            key={`image-${values.imageId}`}
            label="Image"
            name="imageId"
            form={CONTENT_FORM_ID}
            placeholder="Aucune"
            options={props.images}
            defaultValue={values.imageId}
            error={errors.imageId}
            optional
          />
          <Input
            label="Adresse de l’événement"
            name="slug"
            form={CONTENT_FORM_ID}
            hint="La fin de son adresse. Laissez vide pour la déduire du titre et de la date."
            defaultValue={values.slug}
            error={errors.slug}
            maxLength={120}
            autoComplete="off"
            optional
          />
        </>
      )}
    />
  );
}
