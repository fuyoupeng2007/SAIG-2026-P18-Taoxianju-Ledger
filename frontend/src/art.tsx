// 本地矢量插图
export function Bowl({ id = 1 }: { id?: number }) {
  const drink = id >= 13 && id <= 15,
    egg = id === 9,
    broth = [5, 6, 7, 8].includes(id)
  const beef = [3, 7, 10].includes(id)
  return (
    <svg className="bowl" viewBox="0 0 200 164" aria-hidden="true">
      <ellipse cx="102" cy="135" rx="82" ry="19" fill="#552312" opacity=".17" />
      {drink ? (
        <g>
          <path d="M52 33h96l-14 100q-34 17-68 0Z" fill="#bd4020" />
          <ellipse
            cx="100"
            cy="33"
            rx="48"
            ry="16"
            fill="#ffedcc"
            stroke="#722d19"
            strokeWidth="4"
          />
          <ellipse
            cx="100"
            cy="36"
            rx="42"
            ry="11"
            fill={id === 15 ? '#803227' : '#ffd789'}
          />
          <circle cx="100" cy="88" r="23" fill="#fff1cb" />
          <text
            x="100"
            y="98"
            textAnchor="middle"
            fontSize="27"
            fontWeight="bold"
            fill="#ba3821"
          >
            陶
          </text>
        </g>
      ) : (
        <>
          <path
            d="M12 66Q25 151 100 148Q175 151 188 66"
            fill="#b9381e"
            stroke="#672817"
            strokeWidth="4"
          />
          <path
            d="M20 87Q100 146 180 87M72 141h56"
            fill="none"
            stroke="#ffce80"
            strokeWidth="6"
          />
          <ellipse
            cx="100"
            cy="66"
            rx="89"
            ry="43"
            fill="#fff0cd"
            stroke="#702b12"
            strokeWidth="4"
          />
          <ellipse
            cx="100"
            cy="68"
            rx="80"
            ry="34"
            fill={broth ? '#c47d32' : '#9a461e'}
          />
          {!egg &&
            Array.from({ length: 9 }, (_, i) => (
              <path
                key={i}
                transform={
                  'translate(100 68) rotate(' + i * 39 + ') scale(1 .74)'
                }
                d="M-18 4Q-42 -27 0 -38T29 -4Q5 15 -9 -8T12 -26Q31 -19 14 -8"
                stroke={broth ? '#ffdf90' : '#ffca60'}
                strokeWidth="5"
                fill="none"
                strokeLinecap="round"
              />
            ))}
          {Array.from({ length: 38 }, (_, i) => (
            <circle
              key={i}
              cx={100 + Math.sin(i * 17) * i * 1.18}
              cy={63 + Math.cos(i * 17) * i * 0.58}
              r={beef ? 10 : 6}
              fill={i % 3 ? '#802f11' : '#a74619'}
            />
          ))}
          {id === 1 || id === 11
            ? Array.from({ length: 30 }, (_, i) => (
                <circle
                  key={i}
                  cx={105 + Math.sin(i * 14) * i}
                  cy={54 + Math.cos(i * 14) * i * 0.57}
                  r="4.4"
                  fill="#ff761d"
                  stroke="#be370b"
                  strokeWidth="1.3"
                />
              ))
            : null}
          <g
            transform={
              egg
                ? 'translate(-36 0) scale(1.38 1)'
                : 'translate(44 8) scale(.94 .87)'
            }
          >
            <ellipse
              cx="100"
              cy="68"
              rx="24"
              ry="20"
              fill="#fff2ce"
              stroke="#c77d35"
              strokeWidth="3"
            />
            <circle cx="99" cy="69" r="13" fill="#f9a01b" />
          </g>
          {Array.from({ length: 17 }, (_, i) => (
            <rect
              key={i}
              x={52 + Math.sin(i * 11) * 24}
              y={62 + Math.cos(i * 3) * 13}
              width="12"
              height="8"
              rx="2"
              fill={i % 2 ? '#427133' : '#8eac39'}
              transform={'rotate(' + i * 27 + ' 52 62)'}
            />
          ))}
          <path
            d="M119 55L183 4M126 60L197 16"
            stroke="#512b19"
            strokeWidth="6"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  )
}
