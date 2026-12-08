import { createFormHook } from '@tanstack/react-form';
import {
  ComboboxField,
  MultiComboboxField,
  RadioGroupField,
  SelectField,
  SwitchField,
  TagsField,
} from '@/components/form/choice-fields';
import { DateField } from '@/components/form/date-field';
import { FileField, ImageField } from '@/components/form/file-fields';
import { fieldContext, formContext } from '@/components/form/form-context';
import { QuantityField } from '@/components/form/quantity-field';
import {
  DecimalField,
  NumberField,
  PasswordField,
  TextareaField,
  TextField,
} from '@/components/form/text-fields';

/** `useForm` with the field components attached, used as `<form.AppField>{(field) => <field.TextField />}`. */
export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    TextField,
    NumberField,
    DecimalField,
    QuantityField,
    TextareaField,
    PasswordField,
    SwitchField,
    RadioGroupField,
    ComboboxField,
    MultiComboboxField,
    TagsField,
    SelectField,
    ImageField,
    FileField,
    DateField,
  },
  formComponents: {},
});
