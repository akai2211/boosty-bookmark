const SVG_NS = 'http://www.w3.org/2000/svg';

// Возвращает только каркас: обработчики и список глав подключает вызывающий код.
export function createDetailDom({ manga, t, tCategory, sortAsc, openTitlesInCurrentTab }) {
  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const icon = path => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const shape = document.createElementNS(SVG_NS, 'path');
    shape.setAttribute('d', path);
    svg.append(shape);
    return svg;
  };
  const root = element('div', 'lf-detail');
  const heading = element('h2', 'lf-detail-title');
  const announcements = manga.name === 'Объявления';
  const title = element('span', '', announcements ? tCategory(manga.name) : manga.name);
  title.style.cssText = 'overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
  if (announcements) heading.append(title);
  else {
    const link = element('a', 'lf-detail-title-link');
    link.href = manga.tagId
      ? `https://boosty.to/lightfoxmanga?postsTagsIds=${encodeURIComponent(String(manga.tagId))}`
      : `https://boosty.to/lightfoxmanga?media=all&tag=${encodeURIComponent(manga.name)}`;
    if (!openTitlesInCurrentTab) link.target = '_blank';
    link.title = t('detail_title_tag_tooltip');
    link.append(title, icon('M14,3V5H17.59L7.76,14.83L9.17,16.24L19,6.41V10H21V3M19,19H5V5H12V3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12H19V19Z'));
    heading.append(link);
  }
  root.append(heading, element('div', 'lf-detail-category', manga.category ? tCategory(manga.category) : t('detail_category_undefined')));
  if (!announcements) {
    const container = element('div', 'lf-status-container');
    const select = element('select', 'lf-status-select');
    select.id = 'lf-status-select';
    for (const status of ['favorite', 'watching', 'completed', 'dropped', 'none']) {
      const option = element('option', '', t(`detail_status_${status}`));
      option.value = status;
      if (manga.status === status) option.setAttribute('selected', '');
      select.append(option);
    }
    container.append(element('span', 'lf-field-label', t('detail_tracking_status_label')), select);
    root.append(container);
  }
  const notes = element('div', 'lf-notes-container');
  const textarea = element('textarea', 'lf-notes-textarea', manga.notes == null ? String(manga.notes) : manga.notes);
  textarea.id = 'lf-notes-textarea';
  textarea.placeholder = t('detail_notes_placeholder');
  notes.append(element('span', 'lf-field-label', t('detail_notes_label')), textarea);
  root.append(notes);
  const chapters = element('div');
  const header = element('div', 'lf-chapters-header');
  const sort = element('button', 'lf-sort-btn');
  sort.id = 'lf-sort-btn';
  const sortIcon = icon('M10,18H14V16H10V18M3,6V8H21V6H3M6,13H18V11H6V13Z');
  sortIcon.style.transform = sortAsc ? 'none' : 'rotate(180deg)';
  sort.append(sortIcon, document.createTextNode(` ${t(sortAsc ? 'detail_chapters_sort_oldest' : 'detail_chapters_sort_newest')}`));
  header.append(element('span', 'lf-field-label', t('detail_chapters_count_label', manga.readCount, manga.posts.length)), sort);
  const list = element('div', 'lf-chapters-list');
  list.id = 'lf-chapters-list';
  list.style.marginTop = '10px';
  chapters.append(header, list);
  root.append(chapters);
  return root;
}
