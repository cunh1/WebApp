import { db } from '../db/connection.js';
import { paraSql } from './tempo.js';

export function contar(chave, janelaMs) {
  return db.prepare('SELECT COUNT(*) AS n FROM tentativas_login WHERE chave = ? AND criada_em > ?')
    .get(chave, paraSql(Date.now() - janelaMs)).n;
}
export function tempoRestante(chave, janelaMs) {
  const primeira = db.prepare('SELECT MIN(criada_em) AS primeira FROM tentativas_login WHERE chave = ? AND criada_em > ?')
    .get(chave, paraSql(Date.now() - janelaMs)).primeira;
  return primeira ? Math.max(1, Date.parse(`${primeira.replace(' ', 'T')}Z`) + janelaMs - Date.now()) : 0;
}
export function registrar(chave) {
  db.prepare('INSERT INTO tentativas_login (chave, criada_em) VALUES (?, ?)').run(chave, paraSql());
}
export function limparAntigas(janelaMs) {
  db.prepare('DELETE FROM tentativas_login WHERE criada_em <= ?').run(paraSql(Date.now() - janelaMs));
}
export function limpar(chave) {
  db.prepare('DELETE FROM tentativas_login WHERE chave = ?').run(chave);
}
