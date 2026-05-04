const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const { DataTypes } = require('sequelize');

const Continuation = sequelize.define('Continuation', {
  neq: DataTypes.STRING,
  changeType: DataTypes.STRING,
  regimeType: DataTypes.STRING,
  otherRegime: DataTypes.STRING,
  locationName: DataTypes.STRING,
  effectiveDate: DataTypes.DATE,
}, { timestamps: true });

async function importContinuations() {
  console.log('🚀 Import des continuations/transformations...\n');
  await sequelize.authenticate();
  await Continuation.sync();
  console.log('✅ Table Continuation créée\n');

  const fileStream = fs.createReadStream('C:\\Users\\elvis\\Downloads\\ContinuationsTransformations.csv');
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let errors = 0;
  
  for await (const line of rl) {
    if (isFirstLine) { isFirstLine = false; continue; }
    if (!line.trim()) continue;
    
    const parts = line.split(',');
    if (parts.length < 6) continue;
    
    const neq = parts[0]?.replace(/"/g, '').trim();
    const changeType = parts[1]?.replace(/"/g, '').trim();
    const regimeType = parts[2]?.replace(/"/g, '').trim();
    const otherRegime = parts[3]?.replace(/"/g, '').trim();
    const locationName = parts[4]?.replace(/"/g, '').trim();
    const effectiveDateRaw = parts[5]?.replace(/"/g, '').trim();
    
    if (!neq || !changeType) continue;
    
    let effectiveDate = null;
    try {
      if (effectiveDateRaw && effectiveDateRaw !== '') {
        const date = new Date(effectiveDateRaw);
        if (!isNaN(date.getTime())) effectiveDate = date;
      }
    } catch (e) {}
    
    try {
      await Continuation.create({ neq, changeType, regimeType: regimeType || null, otherRegime: otherRegime || null, locationName: locationName || null, effectiveDate });
      imported++;
      if (imported % 1000 === 0) console.log(`📊 ${imported} continuations importées`);
    } catch (err) {
      errors++;
    }
  }
  
  console.log(`\n✅ ${imported} continuations importées (${errors} erreurs ignorées)`);
  await sequelize.close();
}

importContinuations();