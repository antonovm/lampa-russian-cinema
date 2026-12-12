/* Lampa.plugin */
/* Russian Cinema 0.1.0 — TMDB metadata only; no playback, proxy or credentials. */
(function () {
    'use strict';
    var KEY = '__russian_cinema_v01';
    var VERSION = '0.1.0';
    if (window[KEY]) return;
    var state = window[KEY] = {version: VERSION, status: 'waiting', diagnostic: []};
    var L, $;
    var icon = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4m-4 6h4m10-6h4m-4 6h4"/><path d="m10 9 5 3-5 3z"/></svg>';
    function date(offset, now) {
        var d = new Date((now || new Date()).getTime());
        d.setDate(d.getDate() + offset);
        function pad(n) { return n < 10 ? '0' + n : String(n); }
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }
    function query(type, params, broad) {
        var p = {with_original_language: 'ru', include_adult: 'false', without_genres: type === 'tv' ? '16,10763,10764,10767' : '16'};
        if (!broad) p.with_origin_country = 'RU';
        Object.keys(params).forEach(function (k) { p[k] = params[k]; });
        return 'discover/' + type + '?' + Object.keys(p).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(p[k]); }).join('&');
    }
    function sections(now) {
        var today = date(0, now), recent = date(-90, now), fresh = date(-14, now), tomorrow = date(1, now), future = date(90, now);
        return [
            {title:'Новые российские фильмы', subtitle:'Последние 90 дней · по дате премьеры', type:'movie', url:query('movie', {'primary_release_date.gte':recent,'primary_release_date.lte':today,sort_by:'primary_release_date.desc'})},
            {title:'Новые российские сериалы', subtitle:'Последние 90 дней · по дате первого эфира', type:'tv', url:query('tv', {'first_air_date.gte':recent,'first_air_date.lte':today,sort_by:'first_air_date.desc'})},
            {title:'Сериалы со свежими сериями', subtitle:'Эфиры за 14 дней · по популярности', type:'tv', url:query('tv', {'air_date.gte':fresh,'air_date.lte':today,sort_by:'popularity.desc'})},
            {title:'Популярные фильмы', subtitle:'Премьеры за 90 дней', type:'movie', url:query('movie', {'primary_release_date.gte':recent,'primary_release_date.lte':today,sort_by:'popularity.desc'})},
            {title:'Популярные сериалы', subtitle:'Первые эфиры за 90 дней', type:'tv', url:query('tv', {'first_air_date.gte':recent,'first_air_date.lte':today,sort_by:'popularity.desc'})},
            {title:'Скоро: фильмы', subtitle:'Заявленные премьеры на 90 дней', type:'movie', url:query('movie', {'primary_release_date.gte':tomorrow,'primary_release_date.lte':future,sort_by:'primary_release_date.asc'})},
            {title:'Скоро: сериалы', subtitle:'Заявленные первые эфиры на 90 дней', type:'tv', url:query('tv', {'first_air_date.gte':tomorrow,'first_air_date.lte':future,sort_by:'first_air_date.asc'})},
            {title:'Все русскоязычные фильмы', subtitle:'Без ограничения страны · последние 90 дней', type:'movie', url:query('movie', {'primary_release_date.gte':recent,'primary_release_date.lte':today,sort_by:'primary_release_date.desc'},true)},
            {title:'Все русскоязычные сериалы', subtitle:'Без ограничения страны · последние 90 дней', type:'tv', url:query('tv', {'first_air_date.gte':recent,'first_air_date.lte':today,sort_by:'first_air_date.desc'},true)}
        ];
    }
    function notify(s) { if (L.Noty && L.Noty.show) L.Noty.show(s); }
    function focus() { if (L.Controller && L.Controller.toggle) L.Controller.toggle('menu'); }
    function log(s) { if (window.console && console.log) console.log('[Russian Cinema ' + VERSION + '] ' + s); }
    function openSection(item) {
        L.Activity.push({url:item.url,title:item.title,component:'category_full',source:'tmdb',page:1,card_type:true});
    }
    function picker(items, title, action, back) {
        L.Select.show({title:title,items:items,onSelect:function (item) {
            L.Select.close();
            if (item) action(item);
        },onBack:back || focus});
    }
    function diagnostics() {
        if (!L.Api || typeof L.Api.list !== 'function') { notify('Диагностика: Lampa.Api.list отсутствует'); return; }
        var s = sections();
        var checks = [{title:'Контрольный запрос TMDB',url:'discover/movie?sort_by=popularity.desc&include_adult=false'},s[0],s[1],s[2],s[7]];
        var results = [], index = 0;
        notify('Проверяем TMDB: 5 запросов');
        function next() {
            if (index >= checks.length) {
                state.diagnostic = results;
                results.forEach(function (r) { log(r.title + ': ' + r.subtitle); });
                // Do not steal focus if the user left the menu during diagnostics.
                notify('Диагностика готова: ' + results.filter(function(r){return r.ok;}).length + '/5. Откройте «Результаты диагностики».');
                return;
            }
            var item = checks[index++], done = false;
            var timer = setTimeout(function () { finish(false,'Тайм-аут 10 секунд'); },10000);
            function finish(ok, message) {
                if (done) return; done = true; clearTimeout(timer);
                results.push({title:item.title,subtitle:message,ok:ok}); next();
            }
            try {
                L.Api.list({source:'tmdb',url:item.url,page:1},function (json) {
                    if (!json || !Array.isArray(json.results)) return finish(false,'Некорректный ответ API');
                    var n = json.results.length;
                    finish(true,'Карточек: ' + n + (typeof json.total_results === 'number' ? ' · всего: ' + json.total_results : '') + (n === 0 ? ' · пустой каталог' : ''));
                },function () { finish(false,'Ошибка запроса TMDB'); });
            } catch (e) { finish(false,'Ошибка вызова Lampa API'); }
        }
        next();
    }
    function showMenu() {
        var items = sections();
        items.push({title:'Запустить диагностику',subtitle:'Проверить TMDB и фильтры',action:'diagnostic'});
        items.push({title:'Результаты диагностики',subtitle:'Версия плагина ' + VERSION,action:'results'});
        picker(items,'Российское кино',function (item) {
            if (item.action === 'diagnostic') { focus(); diagnostics(); }
            else if (item.action === 'results') {
                picker(state.diagnostic.length ? state.diagnostic : [{title:'Нет результатов',subtitle:'Сначала запустите диагностику'}],'Диагностика · Lampa ' + ((L.Manifest && (L.Manifest.app_digital || L.Manifest.version)) || '?'),function () { showMenu(); },showMenu);
            } else openSection(item);
        });
    }
    function init(attempt) {
        if (state.status === 'ready') return;
        $ = window.jQuery || window.$;
        if (!$ || !L.Activity || !L.Select) { state.status = 'incompatible'; log('Required Lampa API unavailable'); return; }
        var menu = $('.menu .menu__list').eq(0);
        if (!menu.length) {
            if (attempt < 20) setTimeout(function(){init(attempt+1);},250);
            else { state.status='menu_not_found'; notify('Российское кино: меню не найдено'); }
            return;
        }
        if (!$('.russian-cinema-v01').length) {
            var button = $('<li class="menu__item selector russian-cinema-v01"><div class="menu__ico">'+icon+'</div><div class="menu__text">Российское кино</div></li>');
            button.on('hover:enter',showMenu);
            menu.append(button);
        }
        state.status='ready'; log('ready');
    }
    function boot(attempt) {
        L = window.Lampa;
        if (!L || !L.Listener) {
            if (attempt < 120) setTimeout(function(){boot(attempt+1);},250);
            else state.status='lampa_not_found';
            return;
        }
        if (window.appready) init(0);
        else L.Listener.follow('app',function(e){if(e.type==='ready') init(0);});
    }
    boot(0);
})();
