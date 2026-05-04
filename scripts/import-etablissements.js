const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importEtablissements() {
  console.log('🚀 Import des établissements...\n');
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const fileStream = fs.createReadStream('C:\\Users\\elvis\\Downloads\\Etablissements.csv');
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let updated = 0;
  let notFound = 0;
  let lineCount = 0;
  
  for await (const line of rl) {
    lineCount++;
    if (isFirstLine) { isFirstLine = false; continue; }
    if (!line.trim()) continue;
    
    const values = [];
    let inQuotes = false;
    let current = '';
    
    for (const char of line) {
      if (char === '"') inQuotes = !inQuotes;
      else if (char === ',' && !inQuotes) {
        values.push(current);
        current = '';
      } else current += char;
    }
    values.push(current);
    
    const clean = values.map(v => v.replace(/^"|"$/g, '').trim());
    const neq = clean[0];
    const isPrincipal = clean[2];
    const address = clean[6];
    const postalCode = clean[9];
    const industryCode = clean[10];
    const industryDesc = clean[11];
    
    if (!neq || isPrincipal !== 'O') continue;
    
    const company = await Company.findOne({ where: { businessNumber: neq } });
    if (company) {
      let changed = false;
      if (address && !company.address) { 
        company.address = address; 
        changed = true; 
      }
      if (postalCode && !company.postalCode) { 
        company.postalCode = postalCode; 
        changed = true; 
      }
      if (industryCode && !company.industryCode) { 
        company.industryCode = industryCode; 
        company.industryName = industryDesc; 
        changed = true; 
      }
      if (changed) { 
        await company.save(); 
        updated++; 
      }
      if (updated % 1000 === 0) { 
        console.log(`📊 Mises à jour: ${updated} | Lignes: ${lineCount}`); 
      }
    } else { 
      notFound++; 
    }
  }
  
  console.log(`\n✅ Mises à jour: ${updated} | Non trouvées: ${notFound}`);
  await sequelize.close();
}

importEtablissements();