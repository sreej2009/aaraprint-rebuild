import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

/** The words typed after "Make it", in order. The headline types each, then settles back on the first. */
const TYPED_WORDS = ['yours.', 'special.', 'unique.'] as const;

const TYPE_MS = 90;
const DELETE_MS = 45;
const HOLD_MS = 1800;

/**
 * "Make it yours." with the last word typed out, swapped for a few others and finally typed back.
 * The pre-rendered HTML, screen readers and reduced-motion users always get the plain headline.
 */
export function TypedHeadline({ id, className }: { id: string; className?: string }) {
  const [word, setWord] = useState<string>(TYPED_WORDS[0]);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let cancelled = false;
    const timers: number[] = [];
    const wait = (ms: number) => new Promise<void>((resolve) => timers.push(window.setTimeout(resolve, ms)));

    async function run() {
      setTyping(true);
      setWord('');
      const sequence = [...TYPED_WORDS, TYPED_WORDS[0]];
      for (const [index, next] of sequence.entries()) {
        for (let n = 1; n <= next.length; n++) {
          await wait(TYPE_MS);
          if (cancelled) return;
          setWord(next.slice(0, n));
        }
        if (index === sequence.length - 1) break;
        await wait(HOLD_MS);
        for (let n = next.length - 1; n >= 0; n--) {
          await wait(DELETE_MS);
          if (cancelled) return;
          setWord(next.slice(0, n));
        }
        await wait(250);
      }
      await wait(2400);
      if (!cancelled) setTyping(false);
    }
    void run();
    return () => {
      cancelled = true;
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  return (
    <h1 id={id} className={className}>
      <span className="sr-only">Make it {TYPED_WORDS[0]}</span>
      <span aria-hidden="true">
        <span className="block">Make it</span>
        <span className="block min-h-[1lh] whitespace-nowrap text-home-orange">
          {word}
          <span
            className={cn(
              'ml-[0.06em] inline-block h-[0.78em] w-[0.06em] translate-y-[0.04em] rounded-full bg-home-orange transition-opacity duration-500',
              typing ? 'animate-caret-blink' : 'opacity-0',
            )}
          />
        </span>
      </span>
    </h1>
  );
}
