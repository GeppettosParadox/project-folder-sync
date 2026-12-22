export const defaultAppearance=Object.freeze({theme:'dark',density:'comfortable',textScale:'100',accent:'blue'});
const choices={theme:['dark','light','system'],density:['compact','comfortable','spacious'],textScale:['90','100','110','125'],accent:['blue','cyan','violet']};
export function validateAppearance(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid appearance settings.');
  const settings={};
  for(const [key,values] of Object.entries(choices)){
    if(!values.includes(input[key]))throw Error('Invalid appearance option: '+key);
    settings[key]=input[key];
  }
  return settings;
}
