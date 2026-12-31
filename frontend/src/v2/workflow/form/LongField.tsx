/** A labelled field of several lines that says when its limit is near; as wide as its form. */
import v2 from '../../V2.module.css';
import f from '../Workflow.module.css';
import { CharactersLeft } from './CharactersLeft';

export function LongField({
  label,
  value,
  onChange,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
}) {
  return (
    <div className={f.formWide}>
      <label className={v2.label}>
        {label}
        {/* What a person wrote is kept as written, so page translation leaves it alone. */}
        <textarea
          className={f.textarea}
          translate="no"
          value={value}
          maxLength={maxLength}
          rows={2}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      <CharactersLeft text={value} max={maxLength} />
    </div>
  );
}
