import React from "react";

/** A number that rolls up digit by digit, like a counter, once `play` is true */
export default function RollingNumber({ value, play }) {
  return (
    <span className="tabular-nums">
      <span className="sr-only">{value}</span>
      <span aria-hidden="true">
        {String(value).split("").map((digit, i) => {
          const stop = i * 10 + Number(digit); // later digits make more turns
          return (
            <span key={i} className="roll">
              <span style={{ transform: `translateY(${play ? -stop * 1.5 : 0}em)`, transitionDelay: `${i * 60}ms` }}>
                {Array.from({ length: stop + 1 }, (_, n) => (
                  <span key={n} className="block">{n % 10}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
