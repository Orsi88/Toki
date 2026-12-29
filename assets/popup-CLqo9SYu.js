var e=`:root {
  --bg: #f4f1ec; --card: #ffffff; --wash: #f8f6f3; --soft: #eaf1f3; --ink: #302a2a; --muted: #716966;
  --line: #e5e0da; --line-strong: #d6cec6; --primary: #66504b; --primary-ink: #ffffff; --acc: #a7c4ce;
  --focus: #527f91; --ok: #357b62; --ok-soft: #e2f0e9; --bad: #b34e4c; --bad-soft: #f7e3e2; --icon: #66504b;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #221e1d; --card: #2c2726; --wash: #332d2c; --soft: #34454b; --ink: #f5f0ea; --muted: #bdb3ad;
    --line: #3f3836; --line-strong: #4a4240; --primary: #a7c4ce; --primary-ink: #24343a; --acc: #a7c4ce;
    --focus: #a7c4ce; --ok: #8fd1b4; --ok-soft: #23362f; --bad: #f0a3a1; --bad-soft: #432b2a; --icon: #a7c4ce;
  }
}
* { box-sizing: border-box; }
html, body { overflow-x: hidden; }
body { width: 340px; margin: 0; padding: 12px; background: var(--bg); color: var(--ink); font: 13px "DM Sans", "Segoe UI", system-ui, sans-serif; }
button { font: inherit; color: inherit; cursor: pointer; }
button:focus-visible, input:focus-visible, summary:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
svg { width: 22px; height: 22px; fill: none; stroke: var(--icon); stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; flex: none; }
[hidden] { display: none !important; }

.top { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.top strong { font-size: 16px; letter-spacing: -.01em; }
.seg { margin-left: auto; display: flex; padding: 3px; border-radius: 999px; background: var(--card); border: 1px solid var(--line); }
.seg button { border: 0; background: none; padding: 4px 10px; border-radius: 999px; font-size: 12px; color: var(--muted); }
.seg button[aria-checked="true"] { background: var(--primary); color: var(--primary-ink); }
.seg button[data-rule="Inválido"][aria-checked="true"] { background: var(--bad); color: #fff; }

.forms { display: grid; gap: 8px; }
.wide { display: flex; align-items: center; gap: 12px; text-align: left; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--line); background: var(--card); }
.wide:hover, .grid button:hover, .list button:hover { border-color: var(--acc); background: var(--wash); }
.wide span { display: grid; gap: 1px; }
.wide small { color: var(--muted); font-size: 11.5px; }

.target { display: flex; align-items: center; gap: 8px; margin: 12px 0 0; padding: 7px 10px; border-radius: 10px; font-size: 12px; background: var(--card); border: 1px dashed var(--line-strong); color: var(--muted); min-width: 0; }
.target span { min-width: 0; overflow-wrap: anywhere; }
details:not([open]) label, details:not([open]) input { display: none; }
.target b { color: var(--ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.target i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--line-strong); }
.target.on { border-style: solid; border-color: color-mix(in srgb, var(--ok) 45%, transparent); }
.target.on i { background: var(--ok); }
.label { margin: 14px 2px 8px; color: var(--muted); font-size: 11.5px; text-transform: uppercase; letter-spacing: .05em; }
.grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.grid button { display: grid; justify-items: center; gap: 5px; padding: 10px 4px 8px; border-radius: 12px; border: 1px solid var(--line); background: var(--card); font-size: 11.5px; }

.subhead { display: flex; align-items: center; gap: 8px; }
.subhead b { font-size: 14px; }
.back { border: 1px solid var(--line); background: var(--card); width: 28px; height: 28px; border-radius: 50%; font-size: 18px; line-height: 1; }
.link { border: 0; background: none; color: var(--focus); padding: 4px 2px; font-size: 12px; }
.subhead .link { margin-left: auto; }
.list { list-style: none; margin: 8px 0 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; max-height: 300px; overflow-y: auto; overflow-x: hidden; }
.list li { min-width: 0; }
.list button { width: 100%; display: flex; justify-content: space-between; gap: 10px; align-items: baseline; text-align: left; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); }
.list small { color: var(--muted); font-size: 11px; flex: none; }
.list span { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: "JetBrains Mono", Consolas, monospace; font-size: 12px; }
input { width: 100%; margin-top: 8px; padding: 7px 10px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--card); color: var(--ink); font: inherit; }

.result { margin-top: 12px; padding: 10px 12px; border-radius: 12px; background: var(--card); border: 1px solid var(--line); }
.result-head { display: flex; justify-content: space-between; gap: 8px; color: var(--muted); }
.result.ok { border-color: color-mix(in srgb, var(--ok) 45%, transparent); }
.result.ok #result-note { color: var(--ok); }
.result.warn #result-note { color: var(--bad); }
#result-value { display: block; overflow-wrap: anywhere; margin: 6px 0 8px; font: 14px "JetBrains Mono", Consolas, monospace; word-break: break-all; }
.result-actions { display: flex; gap: 6px; }
.result-actions button { flex: 1; padding: 6px; border-radius: 8px; border: 1px solid var(--line); background: var(--wash); }

footer { display: flex; align-items: center; gap: 10px; margin-top: 12px; padding-top: 8px; border-top: 1px solid var(--line); }
details { margin-left: auto; position: relative; }
summary { list-style: none; cursor: pointer; color: var(--muted); font-size: 15px; padding: 2px 4px; }
summary::-webkit-details-marker { display: none; }
details[open] { position: static; margin-left: auto; }
details[open] label, details[open] input { display: block; }
details label { margin-top: 6px; color: var(--muted); font-size: 11.5px; }
footer details[open] { flex-basis: 100%; }
`;export{e as default};