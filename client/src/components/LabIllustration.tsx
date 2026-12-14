/**
 * components/LabIllustration.tsx — Hình minh họa nét mảnh ở sảnh: máng nghiêng có bi và cổng quang điện (Vật lí),
 * bình nón và cốc thủy tinh đựng dung dịch (Hóa học), kính hiển vi (Sinh học).
 * Đầu vào: className để đặt kích thước/vị trí. Đầu ra: SVG tĩnh, nét theo màu chữ nên hợp cả giao diện sáng và tối.
 */
interface LabIllustrationProps {
  className?: string;
}

export function LabIllustration({ className = '' }: LabIllustrationProps) {
  return (
    <figure className={className}>
      <svg
        viewBox="0 0 560 196"
        role="img"
        aria-label="Hình vẽ dụng cụ: máng nghiêng có viên bi và cổng quang điện, bình nón, cốc thủy tinh, kính hiển vi"
        className="h-auto w-full text-slate-500"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Mặt bàn */}
        <path d="M8 180 H552" strokeOpacity={0.6} />

        {/* Vật lí: máng nghiêng, viên bi, cổng quang điện */}
        <path d="M20 170 L200 116 M20 176 L200 122" />
        <path d="M32 173 V180 M190 122 V180 M182 180 H198" />
        <circle cx={72} cy={146} r={8} />
        <path d="M134 135 V102 H146 V131" />
        <path d="M137 108 H143" strokeOpacity={0.6} />
        <g className="text-lab-500" fill="currentColor" stroke="none">
          <circle cx={140} cy={113} r={2.2} />
        </g>

        {/* Hóa học: bình nón có dung dịch và bọt khí */}
        <g className="text-lab-500" fill="currentColor" stroke="none" fillOpacity={0.22}>
          <path d="M246 150 L233 172 Q231 177 236 177 H304 Q309 177 307 172 L294 150 Z" />
          <rect x={343} y={140} width={54} height={37} rx={2} />
        </g>
        <path d="M262 92 V125 L232 172 Q230 178 236 178 H304 Q310 178 308 172 L278 125 V92 M258 92 H282" />
        <path d="M246 150 Q258 146 270 150 T294 150" strokeOpacity={0.7} />
        <circle cx={270} cy={80} r={3} strokeOpacity={0.6} />
        <circle cx={277} cy={68} r={2} strokeOpacity={0.45} />

        {/* Hóa học: cốc thủy tinh có vạch chia */}
        <path d="M337 98 L342 103 V174 Q342 178 346 178 H394 Q398 178 398 174 V100" />
        <path d="M342 120 H350 M342 135 H347 M342 150 H350 M342 165 H347" strokeOpacity={0.7} />
        <path d="M343 140 Q356 137 370 140 T397 140" strokeOpacity={0.7} />

        {/* Sinh học: kính hiển vi */}
        <rect x={455} y={170} width={72} height={8} rx={3} />
        <path d="M508 170 V132 Q508 112 494 104" />
        <path d="M468 142 H522" />
        <rect x={478} y={78} width={14} height={40} rx={2} />
        <rect x={481} y={66} width={8} height={12} rx={1.5} />
        <path d="M482 118 V128 H488 V118" />
        <circle cx={508} cy={152} r={6} />
        <path d="M466 164 L486 150" strokeOpacity={0.6} />
      </svg>
      <figcaption className="mt-2 text-xs text-slate-500">
        Máng nghiêng, bình nón, cốc thủy tinh, kính hiển vi: đều có trong tủ dụng cụ của phòng thí nghiệm.
      </figcaption>
    </figure>
  );
}
