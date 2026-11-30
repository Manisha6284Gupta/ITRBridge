import { copy } from '../../session/copy';
import type { IfscState } from '../../session/ifsc';
import { Icon } from '../Icon';

export interface IfscStatusProps {
  id: string;
  state: IfscState | null;
}

export function IfscStatus({ id, state }: IfscStatusProps) {
  if (state === null) return null;
  if (state.status === 'checking') {
    return (
      <span className="section__ifsc-status" id={id} data-state="checking" role="status">
        <span className="section__ifsc-spinner" aria-hidden="true" />
        {copy('section.details.ifscChecking')}
      </span>
    );
  }
  if (state.status === 'found') {
    const cityInBranch = state.branch.toLowerCase().includes(state.city.toLowerCase());
    const place = [state.branch, cityInBranch ? '' : state.city].filter(Boolean).join(', ');
    return (
      <span className="section__ifsc-status" id={id} data-state="found" role="status">
        <Icon name="check" />
        {place === '' ? state.bank : copy('section.details.ifscFound', { bank: state.bank, branch: place })}
      </span>
    );
  }
  if (state.status === 'notFound') {
    return (
      <span className="section__ifsc-status" id={id} data-state="notFound" role="alert">
        <Icon name="info" />
        {copy('section.details.ifscNotFound')}
      </span>
    );
  }
  return (
    <span className="section__ifsc-status" id={id} data-state="unavailable" role="status">
      <Icon name="info" />
      {copy('section.details.ifscUnavailable')}
    </span>
  );
}
