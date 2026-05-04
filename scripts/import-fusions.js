const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const { DataTypes } = require('sequelize');

const Merger = sequelize.define('Merger', {
  neq: DataTypes.STRING,
  relatedNeq: DataTypes.STRING,
  companyName: DataTypes.STRING,
  relationType: DataTypes.STRING,
  effectiveDate: DataTypes.DATE,
  isActive: DataTypes.BOOLEAN,
}, { timestamps: true });

async function importFusions() {
  console.log('🚀 Import des fusions/scissions...\n');
  await sequelize.authenticate();
  await Merger.sync();
  console.log('✅ Table Merger créée\n');

  const fileStream = fs.createReadStream('C:\\Users\\elvis\\Downloads\\FusionScissions.csv');
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let errors = 0;
  
  for await (const line of rl) {
    if (isFirstLine) { isFirstLine = false; continue; }
    if (!line.trim()) continue;
    
    const parts = line.split(',');
    if (parts.length < 5) continue;
    
    const neq = parts[0]?.replace(/"/g, '').trim();
    const relatedNeq = parts[1]?.replace(/"/g, '').trim();
    const companyName = parts[2]?.replace(/"/g, '').trim();
    const relationType = parts[3]?.replace(/"/g, '').trim();
    const effectiveDateRaw = parts[4]?.replace(/"/g, '').trim();
    const isActive = parts[5]?.replace(/"/g, '').trim() === 'N' ? false : true;
    
    if (!neq || !companyName) continue;
    
    let effectiveDate = null;
    try {
      if (effectiveDateRaw && effectiveDateRaw !== '') {
        const date = new Date(effectiveDateRaw);
        if (!isNaN(date.getTime())) effectiveDate = date;
      }
    } catch (e) {}
    
    try {
      await Merger.create({ neq, relatedNeq: relatedNeq || null, companyName, relationType, effectiveDate, isActive });
      imported++;
      if (imported % 1000 === 0) console.log(`📊 ${imported} relations importées`);
    } catch (err) {
      errors++;
    }
  }
  
  console.log(`\n✅ ${imported} fusions/scissions importées (${errors} erreurs ignorées)`);
  await sequelize.close();
}

importFusions();