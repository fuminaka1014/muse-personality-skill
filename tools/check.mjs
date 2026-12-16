import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE});
try {
  const source = await readFile(new URL('../SKILL.md',import.meta.url),'utf8');
  const rows = source.split('\n').filter(s=>s.startsWith('| ')).slice(1);
  assert.equal(rows.length,8);
  for (const width of [360, 1024]) {
    const page = await browser.newPage({viewport:{width,height:800}});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value: {
        writeText: async value => {
          if (innerWidth < 500) throw Error('denied');
          window.copied = value;
        }
      }});
      Object.defineProperty(window,'speechSynthesis',{get(){throw Error('Unexpected synthesis')}});
    });
    await page.goto(new URL('../preview.html',import.meta.url).href);
    for (const row of rows) {
      const values = row.split('|').slice(1,-1).map(v=>v.trim());
      await page.getByRole('button',{name:values[0],exact:true}).click({timeout:2000});
      assert.equal(await page.locator('[aria-pressed=true]').count(),1);
      for (const [i,key] of ['name','style','text','tone','voice'].entries())
        assert.equal(await page.locator('#'+key).textContent(),values[i]);
      await page.selectOption('#humor',{label:'なし'});
      await page.click('#copy');
      const result = width<500 ? await page.inputValue('textarea') : await page.evaluate(()=>window.copied);
      assert(result.startsWith(source));
      assert(result.slice(source.length).includes('性格は'+values[0]+'。冗談はなし'));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    assert.deepEqual(errors,[]);
    console.log(width,'px: 8 profiles passed');
    await page.close();
  }
} finally {
  await browser.close();
}
