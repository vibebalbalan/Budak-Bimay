import { useEffect, useRef } from 'react';

export default function Reveal({ as: Element = 'section', children, ...props }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    if (
      !window.IntersectionObserver ||
      !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches
    )
      return;

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        node.dataset.reveal = 'visible';
        observer.disconnect();
      }
    });
    node.dataset.reveal = 'waiting';
    observer.observe(node);
    return () => {
      observer.disconnect();
      delete node.dataset.reveal;
    };
  }, []);
  return (
    <Element ref={ref} {...props}>
      {children}
    </Element>
  );
}
