import type { CourseRouting } from "@/lib/course-visit";

export function CourseRoutingMap({
  map,
  name,
  hole,
  className,
}: {
  map: CourseRouting;
  name: string;
  hole?: number;
  className?: string;
}) {
  const focus = hole && map.focus ? map.focus : null;
  return (
    <svg
      className={className}
      data-course-routing={map.holes}
      viewBox="0 0 196 144"
      role="img"
      aria-label={`${name}, ${map.holes}-hole routing, north up${focus ? ", hole " + hole + " highlighted" : ""}`}
    >
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={map.routes} stroke="#0b3228" strokeWidth="9" />
        <path d={map.routes} stroke="#79ad7a" strokeWidth="5" />
        <path d={map.routes} stroke="#d6ebb4" strokeWidth="1.1" strokeDasharray="1 3" />
        <path d={map.greens} stroke="#164833" strokeWidth="8" />
        <path d={map.greens} stroke="#daf0ab" strokeWidth="5" />
        {focus && (
          <>
            <path d={focus.line} stroke="#163e2e" strokeWidth="10" />
            <path d={focus.line} stroke="#ffda7c" strokeWidth="5" />
            <g transform={`translate(${focus.tee})`}>
              <circle r="4" stroke="#ffda7c" strokeWidth="2" fill="#103326" />
            </g>
            <g transform={`translate(${focus.green})`}>
              <circle r="7" stroke="#ffda7c" strokeWidth="1.5" />
              <circle r="4" fill="#ffda7c" />
            </g>
          </>
        )}
      </g>
    </svg>
  );
}
