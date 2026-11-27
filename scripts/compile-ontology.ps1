$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$scriptsDir = Join-Path $root "services\engine-py\.venv\Scripts"
$outDir = Join-Path $root "ontology\generated"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function Invoke-LinkMlGen {
  param([string]$GenCmd, [string]$SchemaPath, [string]$OutPath)
  $cmdPath = Join-Path $scriptsDir $GenCmd
  $errLog = [System.IO.Path]::GetTempFileName()
  $tmpOut = [System.IO.Path]::GetTempFileName()
  try {
    $proc = Start-Process -FilePath $cmdPath -ArgumentList "`"$SchemaPath`"" -NoNewWindow -Wait -PassThru -RedirectStandardOutput $tmpOut -RedirectStandardError $errLog
    if ($proc.ExitCode -ne 0) {
      $errText = Get-Content $errLog -Raw -ErrorAction SilentlyContinue
      throw "LinkML generator $GenCmd failed ($($proc.ExitCode)): $errText"
    }
    # Copy to UTF-8 without BOM
    $bytes = [System.IO.File]::ReadAllBytes($tmpOut)
    if ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF) {
      $bytes = $bytes[3..($bytes.Length - 1)]
    }
    [System.IO.File]::WriteAllBytes($OutPath, $bytes)
  } finally {
    Remove-Item $errLog, $tmpOut -Force -ErrorAction SilentlyContinue
  }
}

$metaYaml = Join-Path $root "ontology\meta-kernel.linkml.yaml"
$projectYaml = Join-Path $root "ontology\project-kernel.linkml.yaml"
$codeYaml = Join-Path $root "ontology\code-graph.linkml.yaml"
$sdlcYaml = Join-Path $root "ontology\sdlc-kernel.linkml.yaml"
$bridgeYaml = Join-Path $root "ontology\sdlc-project-bridge.linkml.yaml"

Write-Host "[ontology] Compiling meta-kernel.linkml.yaml..."
Invoke-LinkMlGen "gen-owl.cmd" $metaYaml (Join-Path $outDir "meta-kernel.owl.ttl")
Invoke-LinkMlGen "gen-shacl.cmd" $metaYaml (Join-Path $outDir "meta-kernel.shacl.ttl")
Invoke-LinkMlGen "gen-json-schema.cmd" $metaYaml (Join-Path $outDir "meta-kernel.schema.json")
Invoke-LinkMlGen "gen-typescript.cmd" $metaYaml (Join-Path $root "src\pipeline\generated\meta-kernel.types.ts")

Write-Host "[ontology] Compiling project-kernel.linkml.yaml..."
Invoke-LinkMlGen "gen-owl.cmd" $projectYaml (Join-Path $outDir "project-kernel.owl.ttl")
Invoke-LinkMlGen "gen-shacl.cmd" $projectYaml (Join-Path $outDir "project-kernel.shacl.ttl")
Invoke-LinkMlGen "gen-json-schema.cmd" $projectYaml (Join-Path $outDir "project-kernel.schema.json")
Invoke-LinkMlGen "gen-typescript.cmd" $projectYaml (Join-Path $root "src\pipeline\generated\project-kernel.types.ts")

Write-Host "[ontology] Compiling sdlc-kernel.linkml.yaml..."
Invoke-LinkMlGen "gen-owl.cmd" $sdlcYaml (Join-Path $outDir "sdlc-kernel.owl.ttl")
Invoke-LinkMlGen "gen-shacl.cmd" $sdlcYaml (Join-Path $outDir "sdlc-kernel.shacl.ttl")
Invoke-LinkMlGen "gen-json-schema.cmd" $sdlcYaml (Join-Path $outDir "sdlc-kernel.schema.json")
Invoke-LinkMlGen "gen-typescript.cmd" $sdlcYaml (Join-Path $root "src\pipeline\generated\sdlc-kernel.types.ts")

Write-Host "[ontology] Compiling sdlc-project-bridge.linkml.yaml..."
Invoke-LinkMlGen "gen-owl.cmd" $bridgeYaml (Join-Path $outDir "sdlc-project-bridge.owl.ttl")
Invoke-LinkMlGen "gen-shacl.cmd" $bridgeYaml (Join-Path $outDir "sdlc-project-bridge.shacl.ttl")
Invoke-LinkMlGen "gen-json-schema.cmd" $bridgeYaml (Join-Path $outDir "sdlc-project-bridge.schema.json")
Invoke-LinkMlGen "gen-typescript.cmd" $bridgeYaml (Join-Path $root "src\pipeline\generated\sdlc-project-bridge.types.ts")

Write-Host "[ontology] Compiling code-graph.linkml.yaml..."
Invoke-LinkMlGen "gen-owl.cmd" $codeYaml (Join-Path $outDir "code-graph.owl.ttl")
Invoke-LinkMlGen "gen-shacl.cmd" $codeYaml (Join-Path $outDir "code-graph.shacl.ttl")
Invoke-LinkMlGen "gen-json-schema.cmd" $codeYaml (Join-Path $outDir "code-graph.schema.json")
Invoke-LinkMlGen "gen-owl.cmd" $codeYaml (Join-Path $root "ontology\code-graph.owl.ttl")
Invoke-LinkMlGen "gen-shacl.cmd" $codeYaml (Join-Path $root "ontology\code-graph.shacl.ttl")
Invoke-LinkMlGen "gen-json-schema.cmd" $codeYaml (Join-Path $root "ontology\code-graph.schema.json")
Invoke-LinkMlGen "gen-typescript.cmd" $codeYaml (Join-Path $root "src\pipeline\generated\ontology.types.ts")

Write-Host "[ontology] Done (UTF-8 without BOM)."
