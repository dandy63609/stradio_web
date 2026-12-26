import React, { useEffect, useRef, useState } from "react";

/**
 * Content that changes: the old fades out first, then the new one comes in (.swap in motion.css).
 * id: a new value means new content. out: how long the old one takes to leave, in ms.
 */
export default function Swap({ as: Tag = "div", id, out = 120, className = "", children }) {
  const [held, setHeld] = useState({ id, children });
  const next = useRef(children);
  const leaving = held.id !== id;
  useEffect(() => {
    next.current = children;
  });
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setHeld({ id, children: next.current }), out);
    return () => clearTimeout(timer);
  }, [id, leaving, out]);
  return (
    <Tag key={held.id} data-leaving={leaving || undefined} style={{ "--swap-out": `${out}ms` }} className={`swap ${className}`}>
      {leaving ? held.children : children}
    </Tag>
  );
}
