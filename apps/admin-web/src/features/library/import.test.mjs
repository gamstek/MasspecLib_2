import { test } from 'node:test'
import assert from 'node:assert/strict'
import xlsx from 'xlsx'
import { parseWorkbook } from './import.ts'
test('workbook: group spectra, keep zero intensity and reject orphan peaks', () => {
  const book = xlsx.utils.book_new()
  const sheet = xlsx.utils.aoa_to_sheet
  xlsx.utils.book_append_sheet(
    book,
    sheet([
      ['谱图编号*', '化合物名称', 'Q1'],
      ['a', '甲', 20],
      ['b', '甲', 30]
    ]),
    '谱图信息'
  )
  xlsx.utils.book_append_sheet(
    book,
    sheet([
      ['谱图编号*', 'm/z*', '相对强度*'],
      ['a', 10, 0],
      ['b', 14, 12]
    ]),
    '峰列表'
  )
  const parse = () => parseWorkbook(xlsx.write(book, { type: 'array', bookType: 'xlsx' }))
  const rows = parse()
  assert.equal(rows.length, 1)
  assert.equal(rows[0].spectra.length, 2)
  assert.equal(rows[0].spectra[0].peaks[0].intensity, 0)
  book.Sheets['峰列表'].A2.v = 'x'
  assert.throws(parse, /未知谱图/)
})
