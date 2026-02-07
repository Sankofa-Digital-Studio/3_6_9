const fs = require('fs');
const path = require('path');
const pdf = require('pdf-parse');

async function main(){
  const args = process.argv.slice(2);
  if(args.length === 0){
    console.error('Usage: node scripts/extract_pdf.js <file.pdf> [--json]');
    process.exit(1);
  }

  const filePath = args[0];
  const asJson = args.includes('--json');
  if(!fs.existsSync(filePath)){
    console.error('File not found:', filePath);
    process.exit(1);
  }

  const dataBuffer = fs.readFileSync(filePath);
  const data = await pdf(dataBuffer);

  if(asJson){
    const out = {
      file: path.basename(filePath),
      pages: data.numpages,
      text: data.text
    };
    process.stdout.write(JSON.stringify(out, null, 2));
  } else {
    process.stdout.write(data.text);
  }
}

main().catch((err)=>{
  console.error('PDF extract failed:', err.message);
  process.exit(1);
});
