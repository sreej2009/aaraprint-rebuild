import { useCallback, useEffect, useState } from 'react';
import { backOffice, type BackOffice } from './office';

/** The answer to a back office question, asked again whenever something changes (in any tab). */
export function useOffice<T>(ask: (office: BackOffice) => Promise<T>, deps: readonly unknown[]): { data: T | null; error: string | null } {
  const [answer, setAnswer] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the caller names what the question depends on
  const question = useCallback(ask, deps);
  useEffect(() => {
    const office = backOffice();
    let latest = 0;
    let live = true;
    const load = () => {
      const mine = ++latest;
      question(office).then(
        (data) => live && mine === latest && setAnswer({ data, error: null }),
        (error: unknown) => live && mine === latest && setAnswer({ data: null, error: error instanceof Error ? error.message : 'This couldn’t be loaded.' }),
      );
    };
    load();
    const stop = office.subscribe(load);
    return () => {
      live = false;
      stop();
    };
  }, [question]);
  return answer;
}
