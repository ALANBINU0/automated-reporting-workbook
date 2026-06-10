# PowerShell Web Server serving files on http://localhost:8000
# Run this script using: powershell -File server.ps1

$port = 8000
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")

try {
    $listener.Start()
    Write-Host "=================================================="
    Write-Host "  Automated Reporting Workbook Web Server"
    Write-Host "  Running at: http://localhost:$port/"
    Write-Host "  Press Ctrl+C in this terminal window to stop."
    Write-Host "=================================================="
} catch {
    Write-Error "Failed to start listener on port $port. Check if port is already in use."
    Exit 1
}

# Keep track of working directory
$baseDir = Get-Location

while ($listener.IsListening) {
    try {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        
        $rawPath = $request.Url.LocalPath
        if ($rawPath -eq "/") {
            $rawPath = "/index.html"
        }
        
        # Decode URL path and build local path
        $decodedPath = [System.Uri]::UnescapeDataString($rawPath)
        $localPath = [System.IO.Path]::Combine($baseDir.Path, $decodedPath.TrimStart('/'))
        
        if (Test-Path $localPath -PathType Leaf) {
            $bytes = [System.IO.File]::ReadAllBytes($localPath)
            
            # Determine MIME type
            $ext = [System.IO.Path]::GetExtension($localPath).ToLower()
            $mime = "application/octet-stream"
            switch ($ext) {
                ".html" { $mime = "text/html; charset=utf-8" }
                ".css"  { $mime = "text/css; charset=utf-8" }
                ".js"   { $mime = "application/javascript; charset=utf-8" }
                ".json" { $mime = "application/json; charset=utf-8" }
                ".png"  { $mime = "image/png" }
                ".jpg"  { $mime = "image/jpeg" }
                ".jpeg" { $mime = "image/jpeg" }
                ".gif"  { $mime = "image/gif" }
                ".svg"  { $mime = "image/svg+xml" }
                ".ico"  { $mime = "image/x-icon" }
            }
            
            $response.ContentType = $mime
            $response.ContentLength64 = $bytes.Length
            $response.StatusCode = 200
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            # 404 Page Not Found
            $msg = "File not found: $rawPath"
            $bytes = [System.Text.Encoding]::UTF8.GetBytes($msg)
            $response.ContentType = "text/plain; charset=utf-8"
            $response.ContentLength64 = $bytes.Length
            $response.StatusCode = 404
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
        }
        
        $response.OutputStream.Close()
        Write-Host "Served: $rawPath (200)"
    } catch {
        # Handle exceptions gracefully
        if ($response) {
            try {
                $response.StatusCode = 500
                $response.OutputStream.Close()
            } catch {}
        }
        Write-Host "Request error: $_"
    }
}
