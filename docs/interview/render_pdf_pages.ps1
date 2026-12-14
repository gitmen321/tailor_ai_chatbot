# Render each PDF page locally with Windows.Data.Pdf for visual inspection.
param(
  [Parameter(Mandatory=$true)][string]$PdfPath,
  [Parameter(Mandatory=$true)][string]$OutputPrefix
)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() |
  Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and $_.GetParameters().Count -eq 1 } |
  Select-Object -First 1
$asAction = [System.WindowsRuntimeSystemExtensions].GetMethods() |
  Where-Object { $_.Name -eq 'AsTask' -and !$_.IsGenericMethod -and $_.GetParameters().Count -eq 1 } |
  Select-Object -First 1
function Await-Result($operation, $resultType) {
  $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
  $task.Wait()
  return $task.Result
}
function Await-Action($operation) {
  $task = $asAction.Invoke($null, @($operation))
  $task.Wait()
}
$storageType = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$pdfType = [Windows.Data.Pdf.PdfDocument,Windows.Data.Pdf,ContentType=WindowsRuntime]
$streamType = [Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
$readerType = [Windows.Storage.Streams.DataReader,Windows.Storage.Streams,ContentType=WindowsRuntime]
$file = Await-Result ($storageType::GetFileFromPathAsync((Resolve-Path -LiteralPath $PdfPath).Path)) $storageType
$document = Await-Result ($pdfType::LoadFromFileAsync($file)) $pdfType
for ($index = 0; $index -lt $document.PageCount; $index++) {
  $page = $document.GetPage($index)
  $stream = New-Object $streamType
  Await-Action ($page.RenderToStreamAsync($stream))
  $size = [int]$stream.Size
  $inputStream = $stream.GetInputStreamAt(0)
  $reader = New-Object $readerType($inputStream)
  $null = Await-Result ($reader.LoadAsync($size)) ([UInt32])
  $bytes = New-Object byte[] $size
  $reader.ReadBytes($bytes)
  $target = '{0}-{1:00}.png' -f $OutputPrefix, ($index + 1)
  [System.IO.File]::WriteAllBytes($target, $bytes)
  Write-Output $target
  $reader.Dispose()
  $inputStream.Dispose()
  $stream.Dispose()
  $page.Dispose()
}
