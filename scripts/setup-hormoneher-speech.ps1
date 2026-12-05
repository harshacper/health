$ErrorActionPreference = 'Stop'

$target = Join-Path (Split-Path $PSScriptRoot -Parent) 'public/hormoneher-speech/assets'
$runtime = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1'
$revision = 'ff4177021cc41f7db950912b73ea4fdf7d01d8e7'
$model = "https://huggingface.co/onnx-community/whisper-tiny/resolve/$revision"
$modelTarget = 'models/whisper-tiny'

function Install-SpeechFile($url, $relativePath, $size = 0, $base64Hash = '') {
    $path = Join-Path $target $relativePath
    if ((Test-Path -LiteralPath $path) -and ($size -eq 0 -or (Get-Item -LiteralPath $path).Length -eq $size)) {
        return
    }

    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($path)) | Out-Null
    $partial = "$path.download"
    Write-Host "Downloading $relativePath"
    $null = Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $partial -TimeoutSec 120
    if ($size -gt 0 -and (Get-Item -LiteralPath $partial).Length -ne $size) {
        throw "Unexpected size downloading $relativePath"
    }
    if ($base64Hash) {
        $digest = [Security.Cryptography.SHA256]::Create()
        $stream = [IO.File]::OpenRead($partial)
        try {
            $actual = [Convert]::ToBase64String($digest.ComputeHash($stream))
            if ($actual -cne $base64Hash) { throw "Checksum mismatch for $relativePath" }
        } finally {
            $stream.Dispose()
            $digest.Dispose()
        }
    }
    Move-Item -LiteralPath $partial -Destination $path -Force
}

Install-SpeechFile "$runtime/dist/transformers.min.js" 'transformers.min.js' 888173 'qlACtw54l5jaJj9fmcYr0+j80MEZJYpJPEDBgGSDZfo='
Install-SpeechFile "$runtime/dist/ort-wasm-simd-threaded.jsep.mjs" 'ort-wasm-simd-threaded.jsep.mjs' 44484 'CPuG7EM8eL+wMsXYSmi46OWo2BJo+jniQxQXmldnpbk='
Install-SpeechFile "$runtime/dist/ort-wasm-simd-threaded.jsep.wasm" 'ort-wasm-simd-threaded.jsep.wasm' 21596019 'xGZV6KlK/EUzjUyyuEBHX4jlAS1SRQmRblBQecAL+jk='

foreach ($file in @('config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json')) {
    Install-SpeechFile "$model/$file" "$modelTarget/$file"
}
Install-SpeechFile "$model/onnx/encoder_model_quantized.onnx" "$modelTarget/onnx/encoder_model_quantized.onnx" 10124990
Install-SpeechFile "$model/onnx/decoder_model_merged_quantized.onnx" "$modelTarget/onnx/decoder_model_merged_quantized.onnx" 30719241

Install-SpeechFile "$runtime/LICENSE" 'TRANSFORMERS-LICENSE.txt' 11358
Install-SpeechFile 'https://raw.githubusercontent.com/openai/whisper/main/LICENSE' 'WHISPER-LICENSE.txt'
Write-Host 'HormoneHer local speech assets are ready.'
