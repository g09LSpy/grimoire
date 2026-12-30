// A map file as another program writes it: Grimoire's own export leaves out links to maps that are not in the file.
import {crc32} from 'node:zlib'

export function mapFile(maps){
  const name=Buffer.from('map.json'),data=Buffer.from(JSON.stringify({format:'grimoiremaps',version:1,maps}))
  const file=Buffer.alloc(30),record=Buffer.alloc(46),end=Buffer.alloc(22)
  file.writeUInt32LE(0x04034b50,0);file.writeUInt16LE(20,4);file.writeUInt16LE(33,12);file.writeUInt32LE(crc32(data),14)
  file.writeUInt32LE(data.length,18);file.writeUInt32LE(data.length,22);file.writeUInt16LE(name.length,26)
  record.writeUInt32LE(0x02014b50,0);record.writeUInt16LE(20,4);file.copy(record,6,4)
  const size=46+name.length
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(size,12);end.writeUInt32LE(30+name.length+data.length,16)
  return Buffer.concat([file,name,data,record,name,end])
}
