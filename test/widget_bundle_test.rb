# frozen_string_literal: true

require "minitest/autorun"
require "tmpdir"
require "fileutils"
require "json"
require "cgi"
require_relative "../scripts/image-optimizer"
require_relative "../scripts/widget-bundle"
require_relative "../scripts/publish-post"

class WidgetBundleTest < Minitest::Test
  def setup
    @root = Dir.mktmpdir("blog-widget-test-")
    @widget = File.join(@root, "demo")
    @repo = File.join(@root, "repo")
    FileUtils.mkdir_p([@widget, File.join(@repo, "_posts"), File.join(@repo, "_data")])
    File.write(File.join(@repo, "_data/categories.yml"), "- slug: tech\n  name: 技术\n")
  end

  def teardown
    FileUtils.remove_entry(@root)
  end

  def bundle(**options)
    WidgetBundle.new(limit: options.fetch(:limit, 1_000_000), total_limit: 3_000_000, image_limit: 1_000_000, compress_images: false)
  end

  def test_bundles_static_module_graph_json_css_and_images_without_running_source
    File.write(File.join(@widget, "values.json"), '{"n":42}')
    File.write(File.join(@widget, "helper.js"), 'export const label="answer";')
    File.write(File.join(@widget, "style.css"), 'button{color:var(--accent)}')
    File.binwrite(File.join(@widget, "image.png"), "fake-image")
    entry = File.join(@widget, "main.js")
    File.write(entry, 'import values from "./values.json"; import {label} from "./helper.js"; import "./style.css"; import image from "./image.png"; export default stage=>{stage.innerHTML=`<button>${label}: ${values.n}</button><img src="${image}">`;}')
    compiler = bundle
    html = compiler.compile(entry)
    assert_includes html, "answer"
    assert_includes html, "42"
    assert_includes html, "data:image/png"
    assert_includes html, "var(--accent)"
    refute_includes html, 'src="./'
    assert_equal 5, compiler.dependencies.size
  end

  def test_html_module_is_bundled_and_classic_resources_still_work
    File.write(File.join(@widget, "main.js"), 'document.body.dataset.answer="42"')
    File.write(File.join(@widget, "classic.js"), 'console.log("classic")')
    entry = File.join(@widget, "main.html")
    File.write(entry, '<html><head></head><body><button>Run</button><script type="module" src="main.js"></script><script src="classic.js"></script></body></html>')
    html = bundle.compile(entry)
    assert_includes html, "42"
    assert_includes html, "classic"
    refute_includes html, 'type="module"'
    refute_includes html, 'src="main.js"'
  end

  def test_rejects_directory_escape_symlinks_external_import_and_dynamic_import
    entry = File.join(@widget, "main.js")
    File.write(File.join(@root, "outside.js"), 'export default 1')
    ['import x from "../outside.js";', 'import x from "https://example.com/x.js";', 'import("./helper.js");'].each do |code|
      File.write(entry, code + 'export default ()=>{}')
      assert_raises(RuntimeError) { bundle.compile(entry) }
    end
    File.symlink(File.join(@root, "outside.js"), File.join(@widget, "link.js"))
    File.write(entry, 'import x from "./link.js";export default ()=>x')
    assert_includes assert_raises(RuntimeError) { bundle.compile(entry) }.message, "符号链接"
    File.write(File.join(@widget, "escape.html"), '<script src="../outside.js"></script>')
    assert_includes assert_raises(RuntimeError) { bundle.compile(File.join(@widget, "escape.html")) }.message, "越过"
    File.write(File.join(@widget, "inner.js"), 'console.log("inner")')
    File.symlink(File.join(@widget, "inner.js"), File.join(@widget, "inner-link.js"))
    File.write(File.join(@widget, "link.html"), '<script src="inner-link.js"></script>')
    assert_includes assert_raises(RuntimeError) { bundle.compile(File.join(@widget, "link.html")) }.message, "符号链接"
  end

  def test_head_modules_wait_for_body_and_keep_document_order_in_browser
    File.write(File.join(@widget, "first.js"), 'document.body.dataset.order="first";document.querySelector("#result").textContent="ready";document.addEventListener("DOMContentLoaded",()=>document.querySelector("#dom-ready").textContent="event-ready");')
    File.write(File.join(@widget, "second.js"), 'document.body.dataset.order += ",second";')
    entry = File.join(@widget, "head-modules.html")
    File.write(entry, '<!doctype html><html><head><script type="module" src="first.js"></script><script type="module" src="second.js"></script></head><body><p id="result">pending</p><p id="dom-ready">pending</p></body></html>')
    html = bundle.compile(entry)
    browser_check = <<~JS
      const { chromium } = require('playwright');
      const fs = require('node:fs');
      (async () => {
        const browser = await chromium.launch({headless:true});
        try {
          const page = await browser.newPage();
          const errors = [];
          page.on('pageerror', error => errors.push(error.message));
          await page.setContent(fs.readFileSync(0,'utf8'), {waitUntil:'load'});
          console.log(JSON.stringify({order:await page.locator('body').getAttribute('data-order'), result:await page.locator('#result').textContent(), eventResult:await page.locator('#dom-ready').textContent(), errors}));
        } finally { await browser.close(); }
      })().catch(error => { console.error(error); process.exit(1); });
    JS
    output, error, status = Open3.capture3("node", "-e", browser_check, stdin_data: html, chdir: File.expand_path("..", __dir__))
    assert status.success?, error
    result = JSON.parse(output)
    assert_equal "first,second", result["order"]
    assert_equal "ready", result["result"]
    assert_equal "event-ready", result["eventResult"]
    assert_empty result["errors"]
  end

  def test_module_dependencies_respect_size_limit
    File.write(File.join(@widget, "values.json"), JSON.generate(data: "a" * 1000))
    entry = File.join(@widget, "main.js")
    File.write(entry, 'import data from "./values.json";export default s=>s.textContent=data.data;')
    assert_includes assert_raises(RuntimeError) { bundle(limit: 200).compile(entry) }.message, "资源过大"
  end

  def test_publisher_uploads_widget_payload_and_posters_without_touching_examples
    File.write(File.join(@widget, "main.js"), 'export default stage=>stage.textContent="hello";')
    File.write(File.join(@root, "poster.svg"), '<svg xmlns="http://www.w3.org/2000/svg"/>')
    source = File.join(@root, "2020-01-01-post.md")
    raw = "---\ntitle: Widget\ncategories: [tech]\n---\n```widget src=\"demo/main.js\" title=\"交互\"\nposter.svg | 预览\n```\n```js\nimport './missing.js'\n```\n```sketch title=\"图\"\n<svg><image href=\"poster.svg\"/><use href=\"#local\"/></svg>\n```\n"
    File.write(source, raw)
    publisher = PostPublisher.new(source: source, repo: @repo, slug: "widget", compress_images: false)
    plan = publisher.plan
    publisher.write
    output = File.read(File.join(@repo, plan[:post]))
    assert_match(%r{widget src="/assets/html-data/[a-f0-9]{64}\.json"}, output)
    assert_match(%r{/assets/posts/media/[a-f0-9]{64}\.svg \| 预览}, output)
    assert_includes output, "import './missing.js'"
    assert_includes output, 'href="#local"'
    assert_equal 1, plan[:resources].size
    assert_equal 1, plan[:html_documents].size
    payload = JSON.parse(File.read(File.join(@repo, plan[:html_documents].first[:payload_destination])))
    assert_equal 1, payload["version"]
    assert_includes payload["html"], "hello"
    assert_equal raw, File.read(source)
  end
end
