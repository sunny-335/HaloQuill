import type { Node as ProseMirrorNode, ResolvedPos } from '@tiptap/pm/model'
import type { EditorView } from '@tiptap/pm/view'
import { CellSelection, TableMap } from '@tiptap/pm/tables'

interface TableLocation {
  table: ProseMirrorNode
  tableStart: number
  map: TableMap
  /** 当前光标/点击位置所在的单元格矩形。 */
  cell: { top: number; left: number; right: number; bottom: number }
}

/** 解析某个位置所在的表格、表格内容起点与单元格坐标。 */
export function locateTable($pos: ResolvedPos): TableLocation | null {
  for (let depth = $pos.depth; depth > 0; depth -= 1) {
    const table = $pos.node(depth)
    if (table.type.name !== 'table') continue
    const tableStart = $pos.start(depth)
    const map = TableMap.get(table)
    const relative = $pos.pos - tableStart
    if (relative <= 0 || relative >= table.nodeSize - 1) return null
    try {
      return { table, tableStart, map, cell: map.findCell(relative) }
    } catch {
      return null
    }
  }
  return null
}

function cellAt(location: TableLocation, row: number, col: number): number {
  return location.tableStart + location.map.positionAt(row, col, location.table)
}

/** 选中光标所在单元格。 */
export function selectCellAt(view: EditorView): boolean {
  const location = locateTable(view.state.selection.$from)
  if (!location) return false
  const pos = cellAt(location, location.cell.top, location.cell.left)
  view.dispatch(view.state.tr.setSelection(CellSelection.create(view.state.doc, pos)))
  view.focus()
  return true
}

export function selectRowAt(view: EditorView): boolean {
  const location = locateTable(view.state.selection.$from)
  if (!location) return false
  const start = cellAt(location, location.cell.top, 0)
  const end = cellAt(location, location.cell.top, location.map.width - 1)
  view.dispatch(view.state.tr.setSelection(CellSelection.create(view.state.doc, start, end)))
  view.focus()
  return true
}

export function selectColumnAt(view: EditorView): boolean {
  const location = locateTable(view.state.selection.$from)
  if (!location) return false
  const start = cellAt(location, 0, location.cell.left)
  const end = cellAt(location, location.map.height - 1, location.cell.left)
  view.dispatch(view.state.tr.setSelection(CellSelection.create(view.state.doc, start, end)))
  view.focus()
  return true
}

export function selectTableAt(view: EditorView): boolean {
  const location = locateTable(view.state.selection.$from)
  if (!location) return false
  const start = cellAt(location, 0, 0)
  const end = cellAt(location, location.map.height - 1, location.map.width - 1)
  view.dispatch(view.state.tr.setSelection(CellSelection.create(view.state.doc, start, end)))
  view.focus()
  return true
}

function anchorCellPos(view: EditorView): number | null {
  const selection = view.state.selection
  if (selection instanceof CellSelection) return selection.$anchorCell.pos
  const location = locateTable(selection.$from)
  if (!location) return null
  return cellAt(location, location.cell.top, location.cell.left)
}

/**
 * Shift + 点击时把单元格选择范围从锚点扩展到点击的单元格。
 * 返回 false 表示不在表格内，交给 ProseMirror 处理普通文本选择。
 */
export function extendCellSelectionTo(view: EditorView, pos: number): boolean {
  const anchor = anchorCellPos(view)
  if (anchor === null) return false
  const anchorLocation = locateTable(view.state.doc.resolve(anchor))
  const targetLocation = locateTable(view.state.doc.resolve(pos))
  if (!anchorLocation || !targetLocation) return false
  if (anchorLocation.tableStart !== targetLocation.tableStart) return false
  const target = cellAt(targetLocation, targetLocation.cell.top, targetLocation.cell.left)
  view.dispatch(view.state.tr.setSelection(CellSelection.create(view.state.doc, anchor, target)))
  view.focus()
  return true
}
