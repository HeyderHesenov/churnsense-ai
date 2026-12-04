/**
 * Which partition a card reads: validation or test, never training. The
 * choice is the page's (``?part=``), so the summary and the errors tab read
 * the same one, and Back undoes a change.
 */
import { Segmented } from '../../components/ui/Toggle';
import { PARTITION_NAMES } from './copy';
import { t } from './messages';
import { PARTITIONS, type Partition } from './tabs';

export function PartitionSwitch({
  value,
  onChange,
}: {
  value: Partition;
  onChange: (value: Partition) => void;
}) {
  const options = PARTITIONS.map((part) => ({ value: part, label: t(PARTITION_NAMES[part]) }));
  return (
    <Segmented label={t('Partition')} options={options} value={value} onChange={onChange} small />
  );
}
