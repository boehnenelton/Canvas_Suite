#!/usr/bin/env python3
"""
test_playwright_ui.py | Playwright E2E UI Tests for Canvas_Diagrammer | Version 1.0.0 | 2026-11-29 | Elton Boehnen | CDBG_PW_100
License: PolyForm-Noncommercial-1.0.0
"""

import asyncio
import functools
import http.server
import json
import os
import sys
import tempfile
import threading
from pathlib import Path

sys.path.insert(0, "/storage/emulated/0/Admin/System/playwright_monitor")
try:
    from feed_helper import attach_live_feed
except ImportError:
    attach_live_feed = None

from termux_playwright import async_playwright_termux, launch

REPO_DIR = Path("/storage/emulated/0/Admin/Dev/Repos/Canvas_Diagrammer")


def start_static_server(directory: Path):
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(directory))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, server.server_address[1]


async def run_tests() -> None:
    server, port = start_static_server(REPO_DIR)
    base_url = f"http://127.0.0.1:{port}/index.html"
    temp_mfdb_path = None

    try:
        async with async_playwright_termux() as playwright_ctx:
            browser = await launch(playwright_ctx, headless=True)
            page = await browser.new_page(viewport={"width": 412, "height": 915})
            if attach_live_feed:
                attach_live_feed(page)

            errors = []
            page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))
            page.on("console", lambda msg: errors.append(f"CONSOLE_ERROR: {msg.text}") if msg.type == "error" else None)

            await page.goto(base_url, timeout=30000, wait_until="domcontentloaded")
            await page.wait_for_timeout(300)

            # 1. Startup gate must be visible initially
            assert await page.is_visible("#be-startup-gate"), "Startup gate must be visible on initial load"

            # 2. Create New must close startup gate and initialize diagram
            await page.fill("#be-startup-dbname", "pw_test_diagram")
            await page.select_option("#be-startup-anchormode", "complex")
            await page.click("#be-startup-create")
            await page.wait_for_timeout(300)

            assert not await page.is_visible("#be-startup-gate"), "Startup gate must close after Create New"
            status_text = await page.text_content("#be-menubar-status")
            assert "pw_test_diagram" in (status_text or ""), f"Unexpected status text: {status_text}"
            assert "COMPLEX" in (status_text or ""), f"Expected COMPLEX in status text: {status_text}"

            # 3. Select Shape tool and place a shape on stage
            await page.click('[data-be-tool="shape"]')
            await page.wait_for_timeout(150)
            stage_box = await page.eval_on_selector("#be-canvas-stage", "el => el.getBoundingClientRect()")
            await page.mouse.click(stage_box["x"] + stage_box["width"] * 0.4, stage_box["y"] + stage_box["height"] * 0.4)
            await page.wait_for_timeout(250)

            shape_count = await page.locator(".be-shape").count()
            assert shape_count == 1, f"Expected 1 shape after placing, got {shape_count}"

            # 4. Switch to Selector tool, select and drag shape
            await page.click('[data-be-tool="selector"]')
            await page.wait_for_timeout(150)
            shape_box = await page.eval_on_selector(".be-shape", "el => el.getBoundingClientRect()")
            shape_center_x = shape_box["x"] + shape_box["width"] / 2
            shape_center_y = shape_box["y"] + shape_box["height"] / 2
            before_pos = await page.eval_on_selector(".be-shape", "el => ({left: el.style.left, top: el.style.top})")

            await page.mouse.move(shape_center_x, shape_center_y)
            await page.mouse.down()
            await page.mouse.move(shape_center_x + 50, shape_center_y + 40, steps=6)
            await page.mouse.up()
            await page.wait_for_timeout(200)

            after_pos = await page.eval_on_selector(".be-shape", "el => ({left: el.style.left, top: el.style.top})")
            assert before_pos != after_pos, f"Shape position did not change after drag: {before_pos} -> {after_pos}"

            # 5. Trigger File -> Save download to capture a real .mfdb132.bejson
            async with page.expect_download() as download_info:
                await page.click('.be-menubar__trigger:has-text("File")')
                await page.click('[data-action="file:save"]')
            download = await download_info.value
            temp_file_descriptor, temp_mfdb_path = tempfile.mkstemp(suffix=".mfdb132.bejson")
            os.close(temp_file_descriptor)
            await download.save_as(temp_mfdb_path)

            with open(temp_mfdb_path, "r", encoding="utf-8") as export_file_handle:
                parsed = json.load(export_file_handle)
            assert parsed.get("Format") == "BEJSON", "Exported package must be BEJSON"

            # 6. Open File -> New / Open, then import the saved file
            await page.click('.be-menubar__trigger:has-text("File")')
            await page.click('[data-action="file:new"]')
            await page.wait_for_timeout(200)
            assert await page.is_visible("#be-startup-gate"), "Startup gate must reopen on File -> New"

            await page.set_input_files("#be-mfdb-file-input", temp_mfdb_path)
            await page.wait_for_timeout(350)
            assert not await page.is_visible("#be-startup-gate"), "Startup gate must close after Import"
            imported_shapes = await page.locator(".be-shape").count()
            assert imported_shapes == 1, f"Expected 1 imported shape, got {imported_shapes}"

            assert not errors, f"Browser errors detected: {errors}"
            print("[✓] Canvas_Diagrammer Playwright UI tests passed (Create New, Place Shape, Select/Drag, Export/Import).")
            await browser.close()
    finally:
        server.shutdown()
        if temp_mfdb_path and os.path.exists(temp_mfdb_path):
            os.remove(temp_mfdb_path)


if __name__ == "__main__":
    asyncio.run(run_tests())
