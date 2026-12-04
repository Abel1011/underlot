import './fonts';
import './styles/app.css';
import { startApp } from './shell/app';
import { applyEmbed } from './embed';

applyEmbed();
void startApp(document.getElementById('app') as HTMLElement);
