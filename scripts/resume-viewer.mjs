// Keep the document renderer on this origin and off the initial page load.
import fs from 'node:fs/promises';
import path from 'node:path';
export async function copyResumeViewer(root, output) {
  const pkg = path.join(root,'node_modules/pdfjs-dist');
  const dest = path.join(output,'pdfjs');
  await fs.mkdir(dest,{recursive:true});
  for (const name of ['pdf.min.mjs','pdf.worker.min.mjs']) {
    await fs.copyFile(path.join(pkg,'legacy/build',name),path.join(dest,name));
  }
  for (const name of ['LICENSE','standard_fonts','cmaps','wasm','iccs']) {
    await fs.cp(path.join(pkg,name),path.join(dest,name),{recursive:true});
  }
  await fs.copyFile(path.join(root,'resume-viewer.mjs'),path.join(output,'resume-viewer.mjs'));
}
