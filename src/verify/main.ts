import '../fonts';
import '../styles/verify.css';
import { applyEmbed } from '../embed';
import { startVerify } from './verify';

applyEmbed();
startVerify(document.getElementById('app')!);
