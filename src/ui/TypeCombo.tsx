import { useEffect, useId, useMemo, useRef, useState } from 'react'

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Grupos com os tipos que batem com a busca (nome do tipo ou do grupo). */
function filterGroups(groups: [string, string[]][], query: string) {
  const wanted = fold(query.trim())
  if (!wanted) return groups
  return groups
    .map(([group, types]) => [group, fold(group).includes(wanted) ? types : types.filter((type) => fold(type).includes(wanted))] as [string, string[]])
    .filter(([, types]) => types.length)
}

type Props = { value: string; groups: [string, string[]][]; label: string; onChange: (value: string) => void }

/** Seletor de tipo com busca: abre uma lista agrupada com campo de pesquisa; setas, Enter e Esc funcionam. */
export function TypeCombo({ value, groups, label, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const listId = useId()
  const shown = useMemo(() => filterGroups(groups, query), [groups, query])
  const flat = useMemo(() => shown.flatMap(([, types]) => types), [shown])

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  useEffect(() => {
    list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const start = () => { setQuery(''); setActive(Math.max(0, groups.flatMap(([, types]) => types).indexOf(value))); setOpen(true) }
  const choose = (type: string) => { onChange(type); setOpen(false) }
  const onKey = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((i) => Math.min(flat.length - 1, i + 1)) }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => Math.max(0, i - 1)) }
    else if (event.key === 'Enter') { event.preventDefault(); if (flat[active]) choose(flat[active]) }
    else if (event.key === 'Escape') { event.preventDefault(); setOpen(false) }
  }

  return (
    <div className="type-combo" ref={box}>
      <button type="button" className="type-combo-value" aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => (open ? setOpen(false) : start())}>
        {value}
      </button>
      {open && (
        <div className="type-combo-pop">
          <input autoFocus type="search" aria-label={`Pesquisar ${label.toLowerCase()}`} aria-controls={listId} placeholder="cpf, rede, endereço…" value={query}
            onChange={(event) => { setQuery(event.target.value); setActive(0) }} onKeyDown={onKey} />
          <div className="type-combo-list" role="listbox" id={listId} ref={list}>
            {flat.length === 0 && <p className="muted">Nenhum tipo com esse nome.</p>}
            {shown.map(([group, types]) => (
              <div key={group} role="group" aria-label={group}>
                <b>{group}</b>
                {types.map((type) => {
                  const mine = flat.indexOf(type)
                  return (
                    <div key={type} role="option" aria-selected={type === value} data-active={mine === active}
                      onMouseEnter={() => setActive(mine)} onMouseDown={(event) => { event.preventDefault(); choose(type) }}>
                      {type}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
