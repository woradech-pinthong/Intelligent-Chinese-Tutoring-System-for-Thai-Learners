param([string]$Docx, [string]$Pdf)
# เปิดด้วย Word เพื่ออัปเดตเลขหน้าในสารบัญ บันทึก และส่งออก PDF ไว้ตรวจหน้าตา
$ErrorActionPreference = "Stop"
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
    $doc = $word.Documents.Open($Docx, $false, $false)
    $doc.Repaginate()
    [void]$doc.Fields.Update()
    $doc.Repaginate()
    [void]$doc.Fields.Update()
    $pages = $doc.ComputeStatistics(2)
    $doc.Save()
    $doc.ExportAsFixedFormat($Pdf, 17)
    Write-Output ("pages=" + $pages)
    $doc.Close($false)
}
finally {
    $word.Quit()
    [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($word)
}
