import Pill from './Pill'

/** "2 錯誤 / 1 提醒" pills; shows "通過" when clean and showPass is set. */
export default function IssueCounts({
  errors,
  warnings,
  showPass,
}: {
  errors: number
  warnings: number
  showPass?: boolean
}) {
  return (
    <>
      {errors > 0 && <Pill tone="err">{errors} 錯誤</Pill>}
      {warnings > 0 && <Pill tone="warn">{warnings} 提醒</Pill>}
      {showPass && !errors && !warnings && <Pill tone="ok">通過</Pill>}
    </>
  )
}
