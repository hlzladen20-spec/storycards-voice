import {decorateInterfaceIcons,interfaceIcon} from './interface-icons.js';

// Use the same destinations and icons during a conversation as on every main page.
const conversationNav = document.createElement('nav');
conversationNav.className = 'bottom-nav conversation-nav';
conversationNav.setAttribute('aria-label', 'Hauptmenü');
for (const [label, target] of [['Home', 'homeNavButton'], ['Vokabeln', 'cardsNavButton'], ['Statistiken', 'progressNavButton'], ['Profil', 'profileNavButton']]) {
  const button = document.createElement('button');
  button.type = 'button';
  const caption = document.createElement('small');
  caption.textContent = label;
  button.append(caption);
  button.addEventListener('click', () => document.getElementById(target).click());
  conversationNav.append(button);
}
document.getElementById('practice').append(conversationNav);

const drawings = {Home:'home',Vokabeln:'cards',Statistiken:'chart',Profil:'user'};
function decorateNavigation(){document.querySelectorAll('.bottom-nav button').forEach((button) => {
  const label = button.querySelector('small');
  if (!label) return;
  const name = label.textContent.trim().split(/\s/)[0];
  if (!drawings[name]||button.dataset.navigationIcon===name) return;button.dataset.navigationIcon=name;
  [...button.childNodes].filter((node) => node !== label).forEach((node) => node.remove());
  button.insertAdjacentHTML('afterbegin',interfaceIcon(drawings[name]));
  if (button.classList.contains('active')) button.setAttribute('aria-current', 'page');
});}
decorateInterfaceIcons(document);
decorateNavigation();
document.addEventListener('storycards-navigation-updated',decorateNavigation);
