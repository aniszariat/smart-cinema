import { Spinner } from '../components/Spinner';

/** While a page's code loads: nothing for 300 ms, then a spinner (most loads are faster). */
export function PageLoading() {
  return (
    <div className="grid min-h-[50vh] place-items-center text-muted">
      <span className="animate-[fade-in_200ms_300ms_both]">
        <Spinner size={28} />
      </span>
    </div>
  );
}
