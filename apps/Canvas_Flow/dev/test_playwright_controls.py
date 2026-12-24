#!/usr/bin/env python3
"""
test_playwright_controls.py | Playwright E2E Controls & Camera Tests for Canvas_Flow | Version 1.0.0 | 2026-11-29 | Elton Boehnen | CFLOW_PW_100
License: PolyForm-Noncommercial-1.0.0
"""

import asyncio
import functools
import http.server
import sys
import threading
from pathlib import Path

sys.path.insert(0, "/storage/emulated/0/Admin/System/playwright_monitor")
try:
    from feed_helper import attach_live_feed
except ImportError:
    attach_live_feed = None

from termux_playwright import async_playwright_termux, launch

REPO_DIR = Path("/storage/emulated/0/Admin/Dev/Repos/Canvas_Flow")


def start_static_server(directory: Path):
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(directory))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, server.server_address[1]


async def run_tests() -> None:
    server, port = start_static_server(REPO_DIR)
    base_url = f"http://127.0.0.1:{port}/index.html"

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

            await page.fill("#be-startup-dbname", "pw_controls_flow")
            await page.click("#be-startup-create")
            await page.wait_for_timeout(300)
            assert not await page.is_visible("#be-startup-gate"), "Startup gate must close"

            # 1. Click anchor dot to open insert modal, then cancel (previously leaked pointerId into camera)
            await page.click('.be-anchor-hit[data-connector-id="1"]')
            await page.wait_for_timeout(150)
            await page.click("#be-panel-insert-cancel")
            await page.wait_for_timeout(150)

            # 2. Zoom in, switch to Pan, drag stage -> pan must NOT zoom
            await page.click('[data-be-option="camera-zoom-in"]')
            await page.click('[data-be-option="camera-zoom-in"]')
            await page.wait_for_timeout(150)
            cam_before_pan = await page.evaluate("() => ({...window.BEHTML_FLOW_APP.camera.state})")

            await page.click('[data-be-option="selector-pan"]')
            await page.wait_for_timeout(100)
            stage_box = await page.eval_on_selector("#be-canvas-stage", "el => el.getBoundingClientRect()")
            stage_center_x = stage_box["x"] + stage_box["width"] / 2
            stage_center_y = stage_box["y"] + stage_box["height"] / 2

            await page.mouse.move(stage_center_x, stage_center_y)
            await page.mouse.down()
            await page.mouse.move(stage_center_x + 60, stage_center_y + 20, steps=6)
            await page.mouse.up()
            await page.wait_for_timeout(150)
            cam_after_pan = await page.evaluate("() => ({...window.BEHTML_FLOW_APP.camera.state})")

            assert abs(cam_after_pan["k"] - cam_before_pan["k"]) < 1e-6, (
                f"Panning must NOT zoom: k changed {cam_before_pan['k']} -> {cam_after_pan['k']}"
            )
            assert cam_after_pan["panX"] != cam_before_pan["panX"], (
                f"Panning must move panX: {cam_before_pan['panX']} -> {cam_after_pan['panX']}"
            )

            # 3. Clicking Selector in Row 1 while in Pan mode must switch back to selector-primary
            await page.click('[data-be-tool="selector"]')
            await page.wait_for_timeout(150)
            is_pan_active = await page.evaluate("() => window.BEHTML_FLOW_APP.camera.isPanTool()")
            assert not is_pan_active, "Clicking Selector main tool while in Pan mode must return to selector-primary"

            # 4. Select and drag node 1
            node_box = await page.eval_on_selector('[data-node-id="1"]', "el => el.getBoundingClientRect()")
            node_center_x = node_box["x"] + node_box["width"] / 2
            node_center_y = node_box["y"] + node_box["height"] / 2
            node_before = await page.evaluate("() => ({...window.BEHTML_FLOW_APP.store.getNodes()[0]})")

            await page.mouse.move(node_center_x, node_center_y)
            await page.mouse.down()
            await page.mouse.move(node_center_x + 50, node_center_y + 40, steps=6)
            await page.mouse.up()
            await page.wait_for_timeout(200)

            selected_id = await page.evaluate("() => window.BEHTML_FLOW_APP.store.state.selectedNodeId")
            node_after = await page.evaluate("() => ({...window.BEHTML_FLOW_APP.store.getNodes()[0]})")
            assert selected_id == 1, f"Expected node 1 selected, got {selected_id}"
            assert (node_after["cx"], node_after["cy"]) != (node_before["cx"], node_before["cy"]), (
                f"Node 1 did not move: {(node_before['cx'], node_before['cy'])} -> {(node_after['cx'], node_after['cy'])}"
            )

            assert not errors, f"Browser errors detected: {errors}"
            print("[✓] Canvas_Flow Playwright controls tests passed (No phantom zoom, Pan works, Selector switch works, Node select/drag works).")
            await browser.close()
    finally:
        server.shutdown()


if __name__ == "__main__":
    asyncio.run(run_tests())
