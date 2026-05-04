const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const { DataTypes } = require('sequelize');

const Merger = sequelize.define('Merger', {
  neq: DataTypes.STRING,
  relatedNeq: DataTypes.STRING,
  companyName: DataTypes.TEXT,
  relationType: DataTypes.STRING,
  effectiveDate: DataTypes.DATE,
  isActive: DataTypes.BOOLEAN,
}, { timestamps: true });

async function importFusionsV2() {
  console.log('🚀 Import des fusions/scissions (v2)...\n');
  await sequelize.authenticate();
  await Merger.sync();
  console.log('✅ Table Merger créée\n');

  const fileStream = fs.createReadStream('C:\\Users\\elvis\\Downloads\\FusionScissions.csv');
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let errors = 0;
  let lineCount = 0;
  
  for await (const line of rl) {
    lineCount++;
    if (isFirstLine) { isFirstLine = false; continue; }
    if (!line.trim()) continue;
    
    const values = [];
    let inQuotes = false;
    let current = '';
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        values.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    values.push(current);
    
    const clean = values.map(v => v.replace(/^"|"$/g, '').trim());
    
    if (clean.length < 5) {
      errors++;
      continue;
    }
    
    const neq = clean[0];
    const relatedNeq = clean[1] || null;
    const companyName = clean[2];
    const relationType = clean[3];
    const effectiveDateRaw = clean[4];
    
    if (!neq || !companyName || neq === 'NEQ') {
      errors++;
      continue;
    }
    
    let effectiveDate = null;
    if (effectiveDateRaw && effectiveDateRaw !== '') {
      const date = new Date(effectiveDateRaw);
      if (!isNaN(date.getTime())) effectiveDate = date;
    }
    
    try {
      await Merger.create({
        neq,
        relatedNeq: relatedNeq || null,
        companyName: companyName.substring(0, 500),
        relationType: relationType || null,
        effectiveDate,
        isActive: true
      });
      imported++;
      if (imported % 5000 === 0) console.log(`📊 ${imported} fusions importées (ligne ${lineCount})`);
    } catch (err) {
      errors++;
    }
  }
  
  console.log(`\n✅ ${imported} fusions/scissions importées`);
  console.log(`📊 Lignes traitées: ${lineCount - 1}`);
  console.log(`❌ Erreurs: ${errors}`);
  await sequelize.close();
}

importFusionsV2();