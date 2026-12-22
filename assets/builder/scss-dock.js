/* TokenForge: Global SCSS dock in the Bricks builder, and in the block editor
 * (TokenForgeDockCfg.platform 'blocks': last row of the editor content area, a
 * button in the editor header, live preview in the editor canvas, no builder
 * class sync), and in the other builders TokenForge supports (platform 'builder':
 * a fixed dock over the bottom of the window, live preview in the canvas that
 * window.TokenForgeBuilder gives, no builder class sync).
 *
 * A panel docked under the canvas (like Bricks' own CSS panel) with the Global
 * SCSS editor, independent of the TokenForge window. A picker in its header also
 * opens the SCSS files (partials and page files; each keeps its own editor, text,
 * rev and undo; live preview and checks use every unsaved text, and nothing but
 * the Global SCSS is synced with builder classes). Files are added, renamed,
 * deleted and set to load on pages in the dashboard.
 *  - live preview: while you type, the compiled SCSS replaces the Global SCSS
 *    part of the TokenForge stylesheet in the canvas (nothing is saved);
 *  - live sync with the builder classes of the same name (when the sync is on):
 *    what you type shows in those classes (Style fields, CSS panel, canvas) right
 *    away, and what you change in the builder comes into the SCSS right away;
 *    nothing is stored until you save (Save here, or the builder's save);
 *  - Save (button or Ctrl/Cmd + S in the editor) stores it, syncs the builder
 *    classes and reloads the stylesheet everywhere;
 *  - a cheatsheet drawer: search classes, variables, mixins and recipes, click to
 *    insert at the caret;
 *  - resizable, minimise / maximise, remembered between visits; opens with a
 *    shortcut (also with the canvas focused) or the SCSS tab under the canvas.
 * If the SCSS changed elsewhere (dashboard, a builder class sync) while you have
 * unsaved edits, the dock asks before overwriting.
 */
( function () {
	'use strict';
	var cfg = window.TokenForgeDockCfg || {};
	if ( ! cfg.restUrl || window.TokenForgeDock ) { return; }

	var MARK = cfg.marker || '/* --- Global SCSS --- */';
	// The block editor: same dock, no builder class sync, the canvas comes from TokenForgeEditor.canvas().
	var BLOCKS = 'blocks' === cfg.platform;
	// Another builder: the canvas and the selected element come from TokenForge's builder tools; nothing of the builder is moved.
	var BUILDER = 'builder' === cfg.platform, FLAT = BLOCKS || BUILDER;
	function tb() { return window.TokenForgeBuilder; }
	var KEY = 'tf-scss-dock-v1', HEAD = 36, MIN_H = 120;
	// st.source: the text last sent to Check.
	var st = {
		open: false, min: false, max: false, h: 300, w: 460, side: 'bottom', live: true, cheat: false,
		loaded: false, saving: false, source: '', enabled: true, sync: false, ref: [], recipes: [], recipesOn: true,
		cheatData: null, cheatQ: '', cheatKind: '', lint: false, lintData: []
	};
	var i18n = window.wp && window.wp.i18n;
	var __ = i18n && i18n.__ ? i18n.__ : function ( s ) { return s; };
	// Puts one value into a translated text (%s).
	function fill( s, v ) { return s.replace( '%s', function () { return v; } ); }

	// The Global SCSS (name '') or one SCSS file: its own editor, saved text, rev and state.
	function newDoc( name ) {
		return { name: name, ed: null, box: null, saved: '', rev: '', dirty: false, quiet: false, fromBuilder: false, unsent: false, status: {}, liveErr: null, elsewhere: null, gone: false, pages: [], types: [], loads: null };
	}
	// cur: the document shown (ed is its editor). docs: the files opened here. files: the list from the server.
	var main = newDoc( '' ), cur = main, docs = Object.create( null ), files = [];
	// Unsaved means "differs from the saved text" (a file deleted elsewhere keeps what you have).
	function mark( d ) { d.dirty = d.ed.getValue() !== d.saved; }
	// For the leave warning: the text of a deleted file is only here, so it counts too.
	function anyDirty() { return main.dirty || Object.keys( docs ).some( function ( n ) { return docs[ n ].dirty || docs[ n ].gone; } ); }
	function norm( s ) { return String( s || '' ).replace( /\r\n?/g, '\n' ); }
	// Page file: compiled by itself, loads on pages or post types; a partial has neither.
	function isPage( d ) { return !! ( ( d.pages && d.pages.length ) || ( d.types && d.types.length ) ); }
	function idsOf( pages ) { return pages.map( function ( p ) { return p.id; } ); }
	// The same wording as the dashboard's file list.
	function loadsOn( f ) {
		return ( f.pages || [] ).map( function ( p ) { return p.title || '#' + p.id; } ).concat( ( f.types || [] ).map( function ( t ) { return t + ' (' + __( 'post type', 'tokenforge-crucible' ) + ')'; } ) ).join( ', ' );
	}
	function fileUrl( name ) { return '/scss-file' + ( cfg.restUrl.indexOf( '?' ) < 0 ? '?' : '&' ) + 'name=' + encodeURIComponent( name ); }
	try { var saved = JSON.parse( window.localStorage.getItem( KEY ) || '{}' ); [ 'open', 'min', 'h', 'w', 'side', 'live', 'cheat' ].forEach( function ( k ) { if ( k in saved ) { st[ k ] = saved[ k ]; } } ); } catch ( e ) {}
	function remember() {
		try { window.localStorage.setItem( KEY, JSON.stringify( { open: st.open, min: st.min, h: st.h, w: st.w, side: st.side, live: st.live, cheat: st.cheat } ) ); } catch ( e ) {}
	}

	function api( path, method, body ) {
		return fetch( ( '/menu-data' === path ? cfg.tfRest : cfg.restUrl ) + path, {
			method: method || 'GET',
			credentials: 'same-origin',
			cache: 'no-store',
			headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': cfg.nonce },
			body: body ? JSON.stringify( body ) : undefined
		} ).then( function ( r ) { if ( ! r.ok ) { throw new Error( 'HTTP ' + r.status ); } return r.json(); } );
	}
	function esc( s ) {
		return String( s == null ? '' : s ).replace( /[&<>"']/g, function ( c ) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ c ]; } );
	}

	var Lint = window.TokenForgeScssLint; // assets/admin/scss-lint.js: draws the findings and makes the fix; no Check button without it.
	var ICON = {
		check: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
		code: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/></svg>',
		book: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5"/><path d="M20 19v3H6.5"/><path d="M8 7h8M8 11h6"/></svg>',
		eye: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
		max: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
		chev: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
		target: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/></svg>',
		side: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg>',
		close: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
		copy: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
	};

	// ---- DOM ------------------------------------------------------------------
	var root = null, tab = null, ed = null, preview = null;
	function build( p ) {
		root = document.createElement( 'div' );
		root.id = 'tf-sdock';
		root.className = 'tf-sdock';
		root.setAttribute( 'role', 'region' );
		root.setAttribute( 'aria-label', 'Global SCSS' );
		root.innerHTML =
			'<div class="tf-sdock-resize" title="Drag to resize"></div>' +
			'<div class="tf-sdock-head">' +
				'<button type="button" class="tf-sdock-title" data-a="min" title="Minimise / restore">' + ICON.code + '<span>Global SCSS</span></button>' +
				'<select class="tf-sdock-file" hidden aria-label="' + esc( __( 'SCSS to edit', 'tokenforge-crucible' ) ) + '"></select>' +
				'<span class="tf-sdock-status" aria-live="polite"></span>' +
				'<div class="tf-sdock-actions">' +
					'<button type="button" class="tf-sdock-btn tf-sdock-live" data-a="live" title="Live preview in the canvas while you type">' + ICON.eye + '<span>Live</span></button>' +
					'<button type="button" class="tf-sdock-btn tf-sdock-cheatbtn" data-a="cheat" title="Cheatsheet: classes, variables, mixins, recipes">' + ICON.book + '<span>Cheatsheet</span></button>' +
					( Lint ? '<button type="button" class="tf-sdock-icon tf-sdock-lintbtn" data-a="lint" title="' + esc( Lint.text.title ) + '" aria-label="' + esc( Lint.text.title ) + '">' + ICON.check + '</button>' : '' ) +
					'<button type="button" class="tf-sdock-icon tf-sdock-goto" data-a="goto" title="Go to the SCSS of the class selected in ' + ( BLOCKS ? 'the block editor' : 'the builder' ) + '">' + ICON.target + '</button>' +
					'<button type="button" class="tf-sdock-icon" data-a="side" title="Dock at the bottom, right or left">' + ICON.side + '</button>' +
					'<button type="button" class="tf-sdock-btn tf-sdock-save" data-a="save" title="Save (Ctrl/Cmd + S in the editor)">Save</button>' +
					'<button type="button" class="tf-sdock-icon" data-a="max" title="Maximise / restore height">' + ICON.max + '</button>' +
					'<button type="button" class="tf-sdock-icon tf-sdock-minbtn" data-a="min" title="Minimise / restore">' + ICON.chev + '</button>' +
					'<button type="button" class="tf-sdock-icon" data-a="close" title="Close (' + esc( label() || 'SCSS tab' ) + ')">' + ICON.close + '</button>' +
				'</div>' +
			'</div>' +
			'<div class="tf-sdock-notice" hidden></div>' +
			'<div class="tf-sdock-body">' +
				'<div class="tf-sdock-editor"><textarea spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Global SCSS"></textarea></div>' +
				'<aside class="tf-sdock-cheat" hidden>' +
					'<div class="tf-sdock-cheat-head"><input type="search" class="tf-sdock-cheat-q" placeholder="Search classes, variables, mixins, recipes" aria-label="Search the cheatsheet">' +
					'<div class="tf-sdock-chips">' + [ [ '', 'All' ], [ 'class', 'Classes' ], [ 'var', 'Variables' ], [ 'mixin', 'Mixins' ], [ 'recipe', 'Recipes' ] ].map( function ( c ) { return '<button type="button" data-kind="' + c[0] + '"' + ( c[0] === st.cheatKind ? ' class="is-on"' : '' ) + '>' + c[1] + '</button>'; } ).join( '' ) + '</div></div>' +
					'<ul class="tf-sdock-cheat-list" role="listbox"></ul>' +
				'</aside>' +
				'<aside class="tf-sdock-cheat tf-sdock-lint" aria-live="polite" hidden></aside>' +
			'</div>';
		tab = document.createElement( 'button' );
		tab.type = 'button';
		tab.className = 'tf-sdock-tab';
		tab.innerHTML = ICON.code + '<span>SCSS</span>';
		tab.title = 'Global SCSS' + ( label() ? ' (' + label() + ')' : '' );
		tab.addEventListener( 'click', function () { if ( BLOCKS ) { toggle(); } else { open(); } } );
		if ( BLOCKS ) {
			// In the block editor the tab is a button in the editor header.
			root.className += ' is-blocks';
			tab.className = 'components-button is-compact tf-sdock-launch';
		}
		if ( BUILDER ) { root.className += ' is-builder'; tab.className += ' is-builder'; }

		// Keys typed here are for the editor, not for Bricks' shortcuts (Delete, Ctrl+Z, Ctrl+S …).
		[ 'keydown', 'keyup', 'keypress' ].forEach( function ( t ) { root.addEventListener( t, function ( e ) { e.stopPropagation(); } ); } );
		root.addEventListener( 'wheel', function ( e ) { e.stopPropagation(); }, { passive: true } );
		root.addEventListener( 'click', onClick );
		root.querySelector( '.tf-sdock-resize' ).addEventListener( 'pointerdown', startResize );
		var q = root.querySelector( '.tf-sdock-cheat-q' );
		q.addEventListener( 'input', function () { st.cheatQ = q.value; renderCheat(); } );
		q.addEventListener( 'keydown', function ( e ) { if ( 'Enter' === e.key ) { e.preventDefault(); var first = root.querySelector( '.tf-sdock-cheat-list li[data-i]' ); if ( first ) { pick( parseInt( first.getAttribute( 'data-i' ), 10 ) ); } } } );
		var sel = root.querySelector( '.tf-sdock-file' );
		sel.addEventListener( 'change', function () { pickDoc( sel.value ); } );

		// In the page first: the editor takes a detached textarea for a shadow root and skips the code editor.
		// shortcut: Bricks keeps the textarea it always had; give it Bricks' own CodeMirror once that is checked live in the dock.
		if ( FLAT ) { p.appendChild( root ); }
		main.box = root.querySelector( '.tf-sdock-editor' );
		makeEditor( main, main.box.querySelector( 'textarea' ), 'Global SCSS' );
		ed = main.ed;
		// The code editor wraps lines by its width: tell it when the dock gets wider or narrower (sidebars, canvas moves).
		if ( FLAT && window.ResizeObserver ) {
			var rw = 0;
			new ResizeObserver( function ( es ) { var w = Math.round( es[0].contentRect.width ); if ( w && w !== rw ) { rw = w; ed.refresh(); } } ).observe( root );
		}
	}

	function makeEditor( d, ta, label ) {
		ta.setAttribute( 'aria-label', label );
		d.ed = window.TokenForgeScssEditor.create( ta, {
			api: api,
			height: 'fill',
			codeEditor: cfg.codeEditor || false, // WordPress's code editor outside Bricks (Bricks has its own CodeMirror).
			textarea: ! cfg.codeEditor, // highlighting off (or a builder without it): never a host page's own CodeMirror.
			data: function () { return { recipes: st.recipes, recipesOn: st.recipesOn, ref: st.ref }; },
			onChange: function ( v ) { changed( v, d ); },
			onSave: function () { save( false ); }
		} );
		if ( d.ed.cm && d.ed.cm.getInputField ) { d.ed.cm.getInputField().setAttribute( 'aria-label', label ); }
	}

	function mount() {
		var p = BLOCKS ? document.querySelector( '.interface-interface-skeleton__content' ) : BUILDER ? ( tb() ? document.body : null ) : document.getElementById( 'bricks-preview' ); // no builder tools (yet): no dock
		// The block editor: only where the editor header is (the launcher lives there), not on the Widgets screen.
		if ( ! p || ( BLOCKS && ! document.querySelector( '.editor-header__settings' ) ) ) { return false; }
		if ( ! root ) { build( p ); }
		if ( preview && preview !== p ) { unpad( preview ); }
		preview = p;
		if ( root.parentNode !== p ) { p.appendChild( root ); }
		if ( BLOCKS ) {
			// Beside the TokenForge button, which stays first.
			var bar = document.querySelector( '.editor-header__settings' ), win = bar && bar.querySelector( '.tf-be-window' );
			if ( bar && ( tab.parentNode !== bar || ( win && tab.previousElementSibling !== win ) ) ) { bar.insertBefore( tab, win ? win.nextSibling : bar.firstChild ); }
			return true;
		}
		if ( tab.parentNode !== p ) { p.appendChild( tab ); }
		return true;
	}
	// The launcher is missing while the editor header exists (the editor draws its header again).
	function lostTab() { return BLOCKS ? !! document.querySelector( '.editor-header__settings' ) && ! tab.isConnected : ! tab.isConnected; }
	function unpad( p ) { if ( BUILDER ) { return; } p.style.paddingBottom = ''; p.style.paddingLeft = ''; p.style.paddingRight = ''; p.style.boxSizing = ''; }

	function height() {
		if ( st.min ) { return HEAD; }
		var room = BUILDER ? window.innerHeight : preview ? preview.getBoundingClientRect().height : 600;
		var h = st.max ? room * 0.72 : st.h;
		return Math.round( Math.max( MIN_H, Math.min( h, room - 80 ) ) );
	}
	function width() {
		var room = BUILDER ? window.innerWidth : preview ? preview.getBoundingClientRect().width : 1200;
		return Math.round( Math.max( 280, Math.min( st.max ? room * 0.6 : st.w, room - 240 ) ) );
	}
	// Other builders: the dock and its tab span the canvas only, so the builder's own panels stay free.
	function overCanvas() {
		var fe = null;
		try { fe = tb().canvasDoc().defaultView.frameElement; } catch ( e ) { fe = null; }
		var r = fe ? fe.getBoundingClientRect() : null, ok = r && r.width > 200;
		// Clamped to the window: a canvas can be wider than the window (Elementor scrolls it sideways).
		root.style.left = ok ? Math.max( 0, Math.round( r.left ) ) + 'px' : '';
		root.style.right = ok ? Math.max( 0, Math.round( window.innerWidth - r.right ) ) + 'px' : '';
		tab.style.left = ok ? Math.round( ( Math.max( 0, r.left ) + Math.min( window.innerWidth, r.right ) ) / 2 - 40 ) + 'px' : '';
		// TokenForge's window button floats at the bottom, above the dock: sit just above it instead of under it.
		var tg = document.querySelector( '.tf-dock-toggle' ), t = tg ? tg.getBoundingClientRect() : null;
		var lift = t && t.width && t.top > window.innerHeight - 120 && t.right > ( ok ? r.left : 0 ) && t.left < ( ok ? r.right : window.innerWidth ) ? Math.round( window.innerHeight - t.top + 6 ) : 0;
		root.style.bottom = lift ? lift + 'px' : '';
		tab.style.bottom = lift ? lift + 'px' : '';
	}
	// Place the dock and push the canvas up by its height.
	function layout() {
		if ( ! mount() ) { return; }
		var hidden = ! st.open || preview.classList.contains( 'is-previewing' );
		root.hidden = hidden;
		tab.hidden = ! BLOCKS && ( ! hidden || ! cfg.tab || preview.classList.contains( 'is-previewing' ) );
		if ( BLOCKS ) { tab.setAttribute( 'aria-pressed', hidden ? 'false' : 'true' ); }
		if ( BUILDER ) { overCanvas(); }
		if ( hidden ) { unpad( preview ); return; }
		// The block editor's content area is a column: the dock is its last row (bottom only).
		var side = ! FLAT && ( 'left' === st.side || 'right' === st.side ) ? st.side : 'bottom';
		root.classList.toggle( 'is-min', st.min );
		root.classList.toggle( 'is-max', st.max && ! st.min );
		root.classList.toggle( 'is-left', 'left' === side );
		root.classList.toggle( 'is-right', 'right' === side );
		unpad( preview );
		if ( ! FLAT ) { preview.style.boxSizing = 'border-box'; }
		if ( 'bottom' === side ) {
			var h = height();
			root.style.width = '';
			root.style.height = h + 'px';
			if ( ! FLAT ) { preview.style.paddingBottom = h + 'px'; }
		} else {
			// Beside the canvas: full height (just the header when minimised).
			var w = width();
			root.style.width = w + 'px';
			root.style.height = st.min ? 'auto' : '';
			if ( ! st.min ) { preview.style[ 'left' === side ? 'paddingLeft' : 'paddingRight' ] = w + 'px'; }
		}
		root.querySelector( '.tf-sdock-live' ).classList.toggle( 'is-on', st.live );
		root.querySelector( '.tf-sdock-cheatbtn' ).classList.toggle( 'is-on', st.cheat );
		root.querySelector( '.tf-sdock-cheat' ).hidden = ! st.cheat || st.min;
		root.querySelector( '.tf-sdock-lint' ).hidden = ! st.lint || st.min;
		if ( Lint ) { root.querySelector( '.tf-sdock-lintbtn' ).classList.toggle( 'is-on', st.lint ); }
		if ( ed ) { ed.refresh(); }
	}

	// ---- Open / close ---------------------------------------------------------
	function open() {
		st.open = true;
		if ( st.min ) { st.min = false; }
		remember();
		layout();
		if ( ! st.loaded ) { fetchSource( true ).then( function () { if ( st.cheat ) { loadCheat(); } } ); } else if ( ! main.dirty ) { fetchSource( false ); }
		loadFiles();
		setTimeout( function () { if ( ed ) { ed.focus(); } }, 30 );
	}
	function close() {
		st.open = false;
		remember();
		layout();
	}
	function toggle() { if ( st.open && ! st.min ) { close(); } else { open(); } }

	// ---- Source ---------------------------------------------------------------
	function setQuiet( d, v ) { d.quiet = true; d.ed.setValue( v ); d.quiet = false; }
	function fetchSource( force ) {
		return api( '/scss' ).then( function ( r ) {
			st.enabled = !! r.enabled; st.sync = ! FLAT && !! r.sync; main.status = r.status || {};
			layout();
			st.ref = r.ref || []; st.recipes = r.recipes || []; st.recipesOn = !! r.recipes_on;
			if ( force || ! main.dirty ) {
				setQuiet( main, r.source || '' );
				main.saved = main.ed.getValue(); main.rev = r.rev || ''; main.dirty = false; main.fromBuilder = false; main.unsent = false; main.elsewhere = null; main.liveErr = null;
				showError( main );
			} else if ( r.rev !== main.rev ) {
				main.elsewhere = r;
			}
			st.loaded = true;
			renderStatus();
			renderNotice();
			renderPicker();
		} ).catch( function ( e ) { status( 'Could not load Global SCSS (' + e.message + ')', 'err' ); } );
	}
	var timer = null;
	function changed( v, d ) {
		d = d || cur;
		if ( d.quiet ) { return; }
		var was = d.dirty;
		d.fromBuilder = false;
		if ( d === main ) { main.unsent = true; }
		mark( d );
		if ( was !== d.dirty ) { renderStatus(); renderPicker(); }
		clearTimeout( timer );
		timer = setTimeout( compile, 450 );
	}
	// The unsaved files, for the preview; the server reads the saved ones itself. Nothing is stored.
	function unsaved() {
		var out = null;
		Object.keys( docs ).forEach( function ( n ) {
			var d = docs[ n ];
			if ( d.dirty ) { out = out || {}; out[ n ] = { code: d.ed.getValue(), pages: idsOf( d.pages ), types: d.types }; }
		} );
		return out;
	}
	// The posts the canvas shows, so page files that load on them can be previewed. None when unknown.
	function pageIds() {
		var found = [];
		try {
			if ( BLOCKS ) {
				found = [ window.wp.data.select( 'core/editor' ).getCurrentPostId() ];
			} else if ( BUILDER ) {
				var doc = canvasDoc(), body = /(?:^|\s)(?:page-id|postid)-(\d+)(?!\S)/;
				var m = body.exec( doc && doc.body ? doc.body.className : '' ) || /[?&](?:post_id|post|id)=(\d+)/.exec( window.location.search ) || body.exec( document.body.className );
				found = m ? [ m[1] ] : [];
			} else {
				var g = gp(), s = ( g && unref( g.$_state ) ) || {}, b = window.bricksData || {};
				found = [ s.postId || b.postId, s.editHeaderId || b.editHeaderId, s.editContentId || b.editContentId, s.editFooterId || b.editFooterId ];
			}
		} catch ( e ) { return []; }
		return found.map( Number ).filter( function ( n, i, all ) { return n > 0 && n === Math.floor( n ) && all.indexOf( n ) === i; } );
	}
	function previewIds() { return files.some( isPage ) || Object.keys( docs ).some( function ( n ) { return isPage( docs[ n ] ); } ) ? pageIds() : []; }
	var compileSeq = 0;
	// quiet: nothing is sent to the builder classes (the text came from them, or it was just saved).
	// The preview is the Global SCSS with every unsaved text; errors are those of the open document.
	function compile( quiet ) {
		var seq = ++compileSeq, d = cur, src = main.ed.getValue(), body = { source: src }, drafts = unsaved(), posts = previewIds();
		if ( drafts ) { body.files = drafts; }
		if ( d !== main ) { body.file = d.name; }
		if ( posts.length ) { body.page_ids = posts; }
		return api( '/scss-compile', 'POST', body ).then( function ( r ) {
			if ( seq !== compileSeq ) { return; }
			d.liveErr = r.error || null;
			if ( d !== main ) { d.loads = !! ( r.page && r.page.loads ); }
			showError( d );
			renderStatus( flash );
			// With an error the last working CSS stays; an error of a page file alone leaves the rest of the preview running.
			var css = 'string' === typeof r.css && ( ! r.error || d !== main ) ? r.css : null;
			if ( st.live && st.enabled ) {
				if ( null !== css ) { live( css ); }
				if ( r.page ) { livePage( r.page.css ); }
			}
			// Only what was typed in the Global SCSS goes to the builder classes: never a file, never a mere switch.
			if ( null !== css && true !== quiet && main.unsent ) { main.unsent = false; livePush( src ); }
		} ).catch( function () {} );
	}

	// ---- SCSS files -------------------------------------------------------------
	// The picker: the Global SCSS, the partials and the page files, unsaved ones marked.
	function renderPicker() {
		var sel = root && root.querySelector( '.tf-sdock-file' );
		if ( ! sel ) { return; }
		// A file deleted elsewhere stays while the dock holds its text.
		var rows = files.filter( function ( f ) { return ! ( docs[ f.name ] && docs[ f.name ].gone ); } )
			.concat( Object.keys( docs ).filter( function ( n ) { return docs[ n ].gone; } ).map( function ( n ) { return docs[ n ]; } ) );
		var opt = function ( value, text, d ) {
			var mark = ! d ? '' : d.gone ? ' (' + __( 'deleted', 'tokenforge-crucible' ) + ')' : d.dirty ? ' (' + __( 'unsaved', 'tokenforge-crucible' ) + ')' : '';
			return '<option value="' + esc( value ) + '">' + esc( text + mark ) + '</option>';
		};
		var group = function ( label, list ) { return list.length ? '<optgroup label="' + esc( label ) + '">' + list.join( '' ) + '</optgroup>' : ''; };
		var partials = [], pages = [];
		rows.forEach( function ( f ) {
			var on = loadsOn( f );
			( on ? pages : partials ).push( opt( f.name, on ? f.name + ' (' + __( 'Loads on:', 'tokenforge-crucible' ) + ' ' + on + ')' : f.name, docs[ f.name ] ) );
		} );
		var hint = __( 'Add, rename or delete files and set Loads on in the dashboard.', 'tokenforge-crucible' );
		var html = opt( '', __( 'Global SCSS', 'tokenforge-crucible' ), main ) + group( __( 'Partials (@use)', 'tokenforge-crucible' ), partials ) + group( __( 'Page files', 'tokenforge-crucible' ), pages ) + '<option disabled>' + esc( hint ) + '</option>';
		// Drawn again only when it changed: an open list would close.
		if ( html !== sel.tfHtml ) { sel.tfHtml = html; sel.innerHTML = html; sel.title = hint; }
		sel.value = cur.name;
		// Files only once the Global SCSS is here: the preview is built on it.
		sel.hidden = ! rows.length || ! st.loaded;
		root.classList.toggle( 'has-files', ! sel.hidden );
	}
	// The open editor changes; every document keeps its own text, cursor and undo.
	function show( d ) {
		if ( d !== cur ) {
			if ( ed.hideHints ) { ed.hideHints(); }
			cur.box.hidden = true;
			cur = d;
			ed = d.ed;
			d.box.hidden = false;
			ed.refresh();
		}
		renderPicker();
		showError( d );
		renderNotice();
		renderStatus();
		if ( st.lint ) { lintRun(); }
		return compile();
	}
	function addDoc( f ) {
		var d = newDoc( f.name ), box = document.createElement( 'div' );
		box.className = 'tf-sdock-editor';
		box.innerHTML = '<textarea spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>';
		root.querySelector( '.tf-sdock-body' ).insertBefore( box, root.querySelector( '.tf-sdock-cheat' ) );
		d.box = box;
		/* translators: %s: file name. */
		makeEditor( d, box.querySelector( 'textarea' ), fill( __( 'SCSS of the file %s', 'tokenforge-crucible' ), f.name ) );
		setQuiet( d, f.code || '' );
		d.saved = d.ed.getValue(); d.rev = f.rev || ''; d.pages = f.pages || []; d.types = f.types || [];
		box.hidden = true; // show() displays it
		docs[ f.name ] = d;
		return d;
	}
	var opening = 0;
	function pickDoc( name ) {
		var seq = ++opening;
		if ( ! name ) { show( main ); return; }
		if ( docs[ name ] ) { show( docs[ name ] ); loadFiles(); return; }
		status( __( 'Loading the file.', 'tokenforge-crucible' ) );
		api( fileUrl( name ) ).then( function ( r ) {
			if ( seq !== opening ) { return; }
			if ( ! r || ! r.ok || ! r.file ) { throw new Error( ( r && r.error ) || 'failed' ); }
			show( docs[ name ] || addDoc( r.file ) );
		} ).catch( function ( e ) {
			if ( seq !== opening ) { return; }
			renderPicker();
			/* translators: %s: error message. */
			status( fill( __( 'Could not open the file (%s).', 'tokenforge-crucible' ), e.message ), 'err' );
			loadFiles();
		} );
	}
	// The saved version of a file: loaded over the text unless that has edits of its own (or force).
	function fetchFile( d, force ) {
		return api( fileUrl( d.name ) ).then( function ( r ) {
			var f = r && r.ok && r.file;
			d.gone = ! f;
			mark( d );
			if ( ! f ) { return; }
			var code = norm( f.code );
			d.pages = f.pages || []; d.types = f.types || [];
			if ( force || ! d.dirty || d.ed.getValue() === code ) {
				if ( d.ed.getValue() !== code ) { setQuiet( d, code ); }
				d.saved = d.ed.getValue(); d.rev = f.rev; d.elsewhere = null; d.liveErr = null;
				mark( d );
			} else {
				d.elsewhere = f;
			}
		} ).then( function () {
			if ( d === cur ) { showError( d ); renderNotice(); renderStatus(); }
			renderPicker();
		} ).catch( function () {} );
	}
	// Files changed, deleted or renamed elsewhere (the dashboard): the text you have is kept.
	function reconcile() {
		var rows = Object.create( null ), changes = false;
		files.forEach( function ( f ) { rows[ f.name ] = f; } );
		Object.keys( docs ).forEach( function ( n ) {
			var d = docs[ n ], f = rows[ n ], was = [ d.gone, d.dirty, !! d.elsewhere ].join();
			d.gone = ! f;
			if ( f ) { d.pages = f.pages || []; d.types = f.types || []; }
			mark( d );
			if ( f && f.rev === d.rev ) { d.elsewhere = null; } else if ( f && ! d.elsewhere ) { fetchFile( d ); }
			if ( d === cur && was !== [ d.gone, d.dirty, !! d.elsewhere ].join() ) { changes = true; }
		} );
		return changes;
	}
	var saves = 0;
	function loadFiles() {
		var at = saves;
		return api( '/scss-files' ).then( function ( r ) {
			// Asked for before a file save that has finished since: old news.
			if ( at !== saves || ! r || ! Array.isArray( r.files ) ) { return; }
			files = r.files;
			if ( reconcile() ) { showError( cur ); renderNotice(); renderStatus(); }
			renderPicker();
		} ).catch( function () {} );
	}

	// ---- Live sync with the builder's classes (nothing is stored; Save stores) ----------
	// SCSS → builder: while you type, the classes with a block show what the block says.
	// Builder → SCSS: a class you change in the builder (Style fields or CSS panel)
	// is written into its block here right away.
	var snaps = {}, pend = {}, liveBusy = false, pushSeq = 0;
	function gp() {
		var el = document.querySelector( 'div.brx-body.main' );
		return el && el.__vue_app__ && el.__vue_app__.config && el.__vue_app__.config.globalProperties;
	}
	// Names of the top-level class blocks (".name {" at the start of a line).
	function blockNames( src ) {
		var out = [], seen = {}, re = /(^|\n)\.(-?[_a-zA-Z][\w-]*)\s*\{/g, m;
		while ( ( m = re.exec( src ) ) ) { if ( ! seen[ m[2] ] ) { seen[ m[2] ] = 1; out.push( m[2] ); } }
		return out;
	}
	function findClass( list, name ) {
		for ( var i = 0; i < list.length; i++ ) { if ( list[ i ] && list[ i ].name === name ) { return list[ i ]; } }
		return null;
	}
	function livePush( src ) {
		var g = st.sync && gp(), list = g && builderClassList( g );
		if ( ! Array.isArray( list ) ) { return; }
		var classes = [], sent = {};
		blockNames( src ).forEach( function ( n ) { var c = findClass( list, n ); if ( c ) { sent[ n ] = JSON.stringify( c.settings || {} ); classes.push( { name: n, settings: JSON.parse( sent[ n ] ) } ); } } );
		if ( ! classes.length ) { return; }
		var seq = ++pushSeq;
		liveBusy = true;
		api( '/scss-live', 'POST', { mode: 'push', source: src, classes: classes } ).then( function ( r ) {
			liveBusy = false;
			if ( seq !== pushSeq || ! r || ! r.ok || ! r.classes || ! r.classes.length ) { return; }
			// A class changed in the builder since it was sent (or not pulled yet) keeps your change.
			var now = gp(), cur = now && builderClassList( now );
			builderClasses( r.classes.filter( function ( c ) {
				var b = Array.isArray( cur ) ? findClass( cur, c.name ) : null, j = b ? JSON.stringify( b.settings || {} ) : null;
				return j === sent[ c.name ] && ( ! ( c.name in snaps ) || j === snaps[ c.name ] );
			} ) );
		} ).catch( function () { liveBusy = false; } );
	}
	// The classes to watch: those with a block, and the one open in the builder.
	// Builder classes are paired with the Global SCSS only, also while a file is open.
	function watched( g ) {
		var names = blockNames( main.ed ? main.ed.getValue() : '' ), ac = unref( g.$_activeClass );
		if ( ac && 'object' === typeof ac && ac.name && names.indexOf( ac.name ) < 0 ) { names.push( ac.name ); }
		return names;
	}
	function liveWatch() {
		if ( ! st.sync || ! st.loaded || ! main.ed || liveBusy || st.saving ) { return; }
		var g = gp(), list = g && builderClassList( g );
		if ( ! Array.isArray( list ) ) { return; }
		var changed = [];
		watched( g ).forEach( function ( n ) {
			var c = findClass( list, n );
			if ( ! c ) { return; }
			var j = JSON.stringify( c.settings || {} );
			if ( ! ( n in snaps ) ) { snaps[ n ] = j; return; }
			if ( j === snaps[ n ] ) { delete pend[ n ]; return; }
			// Wait until the class stays the same for a moment (you may still be typing).
			if ( pend[ n ] !== j ) { pend[ n ] = j; return; }
			changed.push( { name: n, settings: JSON.parse( j ), old: JSON.parse( snaps[ n ] ) } );
			snaps[ n ] = j;
			delete pend[ n ];
		} );
		if ( ! changed.length ) { return; }
		var src = main.ed.getValue();
		liveBusy = true;
		api( '/scss-live', 'POST', { mode: 'pull', source: src, classes: changed } ).then( function ( r ) {
			liveBusy = false;
			if ( r && r.ok && 'string' === typeof r.source && r.source !== main.ed.getValue() && src === main.ed.getValue() ) { fromBuilder( r.source ); }
		} ).catch( function () { liveBusy = false; } );
	}
	// Put SCSS written from a builder change into the Global SCSS, where you were (never into an open file).
	function fromBuilder( src ) {
		var cm = main.ed.cm, at = cm ? cm.getCursor() : null, info = cm ? cm.getScrollInfo() : null;
		setQuiet( main, src );
		if ( cm ) { cm.setCursor( at ); cm.scrollTo( info.left, info.top ); }
		mark( main );
		main.fromBuilder = true;
		main.unsent = false; // the builder has it
		renderStatus();
		renderPicker();
		compile( true );
	}

	// ---- Live preview in the canvas ---------------------------------------------
	function canvasDoc() {
		// Asked every time: the site editor replaces its canvas.
		// A canvas without an iframe is the admin page itself: no live preview there, it would restyle the editor.
		if ( BLOCKS ) { try { var cd = window.TokenForgeEditor && window.TokenForgeEditor.canvas ? window.TokenForgeEditor.canvas() : null; return cd === document ? null : cd; } catch ( e0 ) { return null; } }
		// The top document is never the canvas: the preview would restyle the builder.
		if ( BUILDER ) { try { var bd = tb() ? tb().canvasDoc() : null; return bd && bd !== document ? bd : null; } catch ( e1 ) { return null; } }
		var f = document.getElementById( 'bricks-builder-iframe' );
		try { return f && f.contentDocument; } catch ( e ) { return null; }
	}
	function bust( url, v ) {
		if ( ! v ) { return url; }
		return /[?&]ver=/.test( url ) ? url.replace( /([?&])ver=[^&]*/, '$1ver=' + encodeURIComponent( v ) ) : url + ( url.indexOf( '?' ) > -1 ? '&' : '?' ) + 'ver=' + encodeURIComponent( v );
	}
	// The TokenForge stylesheet in the canvas as an inline <style> (the canvas'
	// hot reload handles that form too), so its Global SCSS part can be swapped.
	var converting = null;
	function canvasStyle() {
		var doc = canvasDoc();
		if ( ! doc ) { return Promise.resolve( null ); }
		if ( BLOCKS ) { return Promise.resolve( blocksStyle( doc ) ); }
		var style = doc.getElementById( 'tokenforge-inline-css' );
		if ( style ) { return Promise.resolve( style ); }
		var link = doc.getElementById( 'tokenforge-css' );
		// A builder canvas without the TokenForge stylesheet: a style with the marker, or one the dock owns.
		if ( ! link ) { return Promise.resolve( BUILDER ? blocksStyle( doc ) : null ); }
		if ( converting ) { return converting; }
		converting = fetch( link.href, { credentials: 'same-origin', cache: 'no-store' } ).then( function ( r ) { return r.text(); } ).then( function ( css ) {
			converting = null;
			if ( ! link.isConnected ) { return doc.getElementById( 'tokenforge-inline-css' ); }
			var s = doc.createElement( 'style' );
			s.id = 'tokenforge-inline-css';
			s.textContent = css;
			link.parentNode.insertBefore( s, link );
			link.remove();
			return s;
		} ).catch( function () { converting = null; return null; } );
		return converting;
	}
	// Block editor: the canvas style that holds the Global SCSS marker (the TokenForge
	// stylesheet), or a style the dock owns when the stylesheet has no Global SCSS yet.
	function blocksStyle( doc ) {
		var own = doc.getElementById( 'tf-sdock-live' ), hit = null;
		doc.querySelectorAll( 'style' ).forEach( function ( s ) { if ( ! hit && s !== own && s.textContent.indexOf( MARK ) > -1 ) { hit = s; } } );
		if ( hit ) { if ( own ) { own.remove(); } return hit; }
		if ( ! own && doc.body ) {
			own = doc.createElement( 'style' );
			own.id = 'tf-sdock-live';
			own.textContent = '\n' + MARK + '\n';
			doc.body.appendChild( own ); // the editor's styles are in the canvas body: after them
		}
		return own;
	}
	function live( css ) {
		return canvasStyle().then( function ( s ) {
			if ( ! s ) { return; }
			var t = s.textContent, i = t.indexOf( '\n' + MARK );
			if ( BLOCKS ) {
				// The saved CSS is kept on the style, to put back when Live goes off; the marker always stays.
				if ( null == s.__tfSaved ) { s.__tfSaved = t; }
				if ( i < 0 ) { i = t.indexOf( MARK ); }
				s.textContent = ( i > -1 ? t.slice( 0, i ) : t ).replace( /\s+$/, '' ) + '\n' + MARK + '\n' + css + '\n';
				return s;
			}
			var base = i > -1 ? t.slice( 0, i ) : t.replace( /\s+$/, '' );
			s.textContent = base + ( css.trim() ? '\n' + MARK + '\n' + css + '\n' : '\n' );
		} );
	}
	// Block editor, after a save: the canvas shows what was saved (also with Live off), and that is the new saved CSS.
	function blocksSaved( src ) {
		if ( ! st.enabled ) { return; }
		return api( '/scss-compile', 'POST', { source: src } ).then( function ( r ) {
			if ( r.error ) { return; }
			return live( r.css || '' ).then( function ( s ) { if ( s ) { s.__tfSaved = s.textContent; } } );
		} ).catch( function () {} );
	}
	// The page files' CSS, printed after the TokenForge stylesheet. saved: it is what is stored now.
	function livePage( css, saved ) {
		var doc = canvasDoc();
		if ( ! doc ) { return; }
		var s = doc.getElementById( 'tokenforge-crucible-page-inline-css' ) || doc.getElementById( 'tf-sdock-page' );
		if ( ! s ) {
			if ( ! css ) { return; }
			s = doc.createElement( 'style' );
			s.id = 'tf-sdock-page';
			s.__tfSaved = '';
			var at = doc.getElementById( 'tokenforge-inline-css' ) || doc.getElementById( 'tokenforge-css' );
			if ( at ) { at.parentNode.insertBefore( s, at.nextSibling ); } else { ( BLOCKS ? doc.body : doc.head || doc.body ).appendChild( s ); }
		} else if ( null == s.__tfSaved ) { s.__tfSaved = s.textContent; }
		if ( saved ) { s.__tfSaved = css; }
		s.textContent = css;
	}
	function pageRestore( doc ) {
		var s = doc.getElementById( 'tokenforge-crucible-page-inline-css' ) || doc.getElementById( 'tf-sdock-page' );
		if ( s && null != s.__tfSaved ) { s.textContent = s.__tfSaved; }
	}
	function pageSaved() {
		var posts = st.enabled ? previewIds() : [];
		if ( ! posts.length ) { return; }
		return api( '/scss-compile', 'POST', { source: '', page_ids: posts } ).then( function ( r ) { if ( r && r.page ) { livePage( r.page.css, true ); } } ).catch( function () {} );
	}
	// Put the saved stylesheet back into the canvas.
	function canvasReload( url, ver ) {
		var doc = canvasDoc();
		if ( ! doc ) { return; }
		if ( ! st.live ) { pageRestore( doc ); }
		if ( BLOCKS ) {
			var bs = blocksStyle( doc );
			if ( bs && null != bs.__tfSaved ) { bs.textContent = bs.__tfSaved; }
			return;
		}
		var s = doc.getElementById( 'tokenforge-inline-css' ), link = doc.getElementById( 'tokenforge-css' );
		// shortcut: a canvas without the TokenForge stylesheet only loses the dock's own preview when Live goes off; reload the builder to see the saved CSS there.
		var own = BUILDER && ! st.live && doc.getElementById( 'tf-sdock-live' );
		if ( own ) { own.textContent = '\n' + MARK + '\n'; }
		var go = function ( u ) {
			// The canvas has the file with every utility class: stay on it.
			if ( link && /\/tokenforge-full\.css/.test( link.href ) ) { u = u.replace( /\/tokenforge\.css/, '/tokenforge-full.css' ); }
			if ( s ) { return fetch( u, { credentials: 'same-origin', cache: 'no-store' } ).then( function ( r ) { return r.text(); } ).then( function ( css ) { s.textContent = css; } ).catch( function () {} ); }
			else if ( link ) { link.href = u; }
		};
		if ( url ) { return go( bust( url, ver ) ); }
		return api( '/css-version' ).then( function ( r ) { return go( bust( r.url, r.ver ) ); } ).catch( function () {} );
	}

	// ---- Save -----------------------------------------------------------------
	function announce( ver, url ) {
		if ( ! ver ) { return; }
		var msg = { type: 'tokenforge:css', ver: String( ver ), url: url || '', from: 'dock' };
		try { if ( channel ) { channel.postMessage( msg ); } } catch ( e ) {}
		try { window.dispatchEvent( new CustomEvent( 'tokenforge:css', { detail: msg } ) ); } catch ( e2 ) {}
	}
	// Classes the SCSS sync changed: update the builder's own copy right away. The
	// class open in the panels is a separate copy ($_state.activeClass) that the
	// builder writes back when you move on, so it gets the new settings too (the
	// way the builder itself does it), and the panels are drawn again.
	function builderClasses( list ) {
		if ( ! list || ! list.length || ! window.TokenForgeCrucibleBuilderClasses ) { return; }
		// Our own change: not sent back into the SCSS.
		list.forEach( function ( c ) { snaps[ c.name ] = JSON.stringify( c.settings || {} ); delete pend[ c.name ]; } );
		window.TokenForgeCrucibleBuilderClasses( list );
	}
	// create: a file deleted elsewhere is made again.
	function save( force, create ) {
		if ( st.saving || ! ed ) { return; }
		if ( cur !== main ) { saveFile( cur, force, create ); return; }
		st.saving = true;
		status( 'Saving…' );
		var src = main.ed.getValue();
		api( '/scss-save', 'POST', { source: src, rev: main.rev, force: !! force } ).then( function ( r ) {
			st.saving = false;
			if ( r.conflict ) { main.elsewhere = r; renderStatus(); renderNotice(); return; }
			if ( ! r.ok ) { throw new Error( r.error || 'failed' ); }
			main.rev = r.rev; main.status = r.status || {}; main.fromBuilder = false; main.elsewhere = null; main.liveErr = null;
			var stored = 'string' === typeof r.source ? norm( r.source ) : src;
			// Text typed while the save ran is kept (and shows as unsaved).
			if ( stored !== src && main.ed.getValue() === src ) { setQuiet( main, stored ); }
			main.saved = stored;
			mark( main );
			showError( main );
			builderClasses( r.synced );
			var shown = BLOCKS ? blocksSaved( main.saved ) : canvasReload( r.css_url, r.css_ver );
			announce( r.css_ver, r.css_url );
			renderNotice();
			renderStatus( syncNote( r ) );
			syncErrors( r );
			renderPicker();
			loadFiles();
			// The reload showed the saved CSS: preview what is still unsaved.
			if ( st.live && anyDirty() ) { Promise.resolve( shown ).then( function () { return compile( true ); } ).then( function () { syncErrors( r ); } ); }
		} ).catch( function ( e ) { st.saving = false; status( 'Save failed: ' + e.message, 'err' ); } );
	}
	// Saves one file with its own Loads on, read right before: a save never turns a page file into a partial.
	function saveFile( d, force, create ) {
		// A file deleted or renamed elsewhere is made again only when you say so (the notice's button).
		if ( d.gone && ! create ) { renderNotice(); renderStatus(); return; }
		st.saving = true;
		status( 'Saving…' );
		var src = d.ed.getValue();
		api( fileUrl( d.name ) ).then( function ( now ) {
			var f = now && now.ok && now.file;
			if ( ! f && ! create ) { d.gone = true; return null; }
			if ( f ) { d.gone = false; d.pages = f.pages || []; d.types = f.types || []; }
			return api( '/scss-file', 'POST', { name: d.name, code: src, rev: d.rev, force: !! force, pages: idsOf( d.pages ), types: d.types } );
		} ).then( function ( r ) {
			st.saving = false;
			if ( null === r ) { mark( d ); renderPicker(); renderNotice(); renderStatus(); return; }
			if ( r.conflict ) { d.elsewhere = r; renderNotice(); renderStatus(); return; }
			if ( ! r.ok || ! r.file ) { throw new Error( r.error || 'failed' ); }
			saves++;
			d.gone = false; d.elsewhere = null; d.liveErr = null; d.status = {};
			d.rev = r.rev; d.pages = r.file.pages || []; d.types = r.file.types || []; d.saved = norm( r.file.code );
			files = r.files || files;
			mark( d );
			renderPicker();
			renderNotice();
			renderStatus();
			fileSaved();
		} ).catch( function ( e ) { st.saving = false; status( 'Save failed: ' + e.message, 'err' ); } );
	}
	// A saved file changes the stylesheet (a partial) or the page CSS (a page file): show both, then what is still unsaved.
	function fileSaved() {
		api( '/css-version' ).then( function ( v ) {
			announce( v.ver, v.url );
			return BLOCKS ? blocksSaved( main.saved ) : canvasReload( v.url, v.ver );
		} ).catch( function () {} ).then( pageSaved ).then( function () { compile( true ); } );
	}
	function syncNote( r ) {
		var n = r.synced ? r.synced.length : 0;
		return n ? n + ' builder class' + ( 1 === n ? '' : 'es' ) + ' updated' : '';
	}
	// A class block that does not compile on its own can't fill its builder class.
	function syncErrors( r ) {
		var errs = r.sync_errors && 'object' === typeof r.sync_errors ? Object.keys( r.sync_errors ) : [];
		if ( errs.length ) { status( 'Not synced: .' + errs.join( ', .' ) + ' (' + r.sync_errors[ errs[0] ] + ')', 'warn' ); }
	}

	// ---- Status + notices ---------------------------------------------------------
	var flash = '';
	function status( text, kind ) {
		var el = root && root.querySelector( '.tf-sdock-status' );
		if ( el ) { el.className = 'tf-sdock-status' + ( kind ? ' is-' + kind : '' ); el.textContent = text; }
	}
	// The error shown for a document: of the last compile, or of the saved text.
	function errorOf( d ) { return d.liveErr || ( ! d.dirty && d.status && d.status.error ) || null; }
	// The line is highlighted only when the error is in the open document itself.
	function showError( d ) {
		var err = errorOf( d );
		d.ed.setError( err && ( err.file || '' ) === d.name ? err : null );
	}
	// "Line 3:5: message"; an error in another file already names that file and line.
	function errorText( err ) {
		var msg = 'string' === typeof err ? err : err.message;
		return ( err.file || '' ) === cur.name && err.line ? 'Line ' + err.line + ( err.column ? ':' + err.column : '' ) + ': ' + msg : msg;
	}
	function renderStatus( extra ) {
		if ( ! root ) { return; }
		flash = extra || '';
		var d = cur, err = errorOf( d ), isMain = d === main;
		// A page file the canvas page does not load is only checked.
		var away = ! isMain && false === d.loads && isPage( d ) ? ' · ' + __( 'not loaded on this page, only checked', 'tokenforge-crucible' ) : '';
		if ( ! st.loaded ) { status( 'Loading…' ); return; }
		if ( ! st.enabled ) { status( 'Global SCSS is switched off (TokenForge, Global SCSS): it is saved but not added to the stylesheet.', 'warn' ); return; }
		if ( d.gone ) { status( __( 'Deleted or renamed somewhere else: your text is kept here.', 'tokenforge-crucible' ), 'warn' ); return; }
		if ( err ) { status( errorText( err ) + ( d.dirty ? ' (the last working CSS stays)' : '' ), 'err' ); return; }
		if ( d.dirty ) { status( 'Unsaved' + ( d.fromBuilder ? ' · changed in the builder, Save keeps it (or save the builder)' : '' ) + ( away || ( st.live ? ' · live preview' : '' ) ) + ( st.sync && isMain ? ' · the builder shows it live' : '' ), 'dirty' ); return; }
		status( 'Saved' + ( flash ? ' · ' + flash : '' ) + away + ( FLAT || ! isMain ? '' : st.sync ? ' · live sync with builder classes' : ' · builder sync off (TokenForge, Global SCSS)' ), 'ok' );
	}
	function renderNotice() {
		if ( ! root ) { return; }
		var n = root.querySelector( '.tf-sdock-notice' ), d = cur, html = '';
		var btn = function ( a, text ) { return '<button type="button" class="tf-sdock-btn" data-a="' + a + '">' + esc( text ) + '</button>'; };
		var say = function ( text ) { return '<span>' + esc( text ) + '</span>'; };
		if ( d.gone ) {
			/* translators: %s: file name. */
			html = say( fill( __( 'The file "%s" was deleted or renamed somewhere else. Your text is kept here.', 'tokenforge-crucible' ), d.name ) ) + btn( 'create', __( 'Create it again', 'tokenforge-crucible' ) );
		} else if ( d.elsewhere ) {
			/* translators: %s: file name. */
			var changedFile = __( 'The file "%s" was changed somewhere else while you had unsaved edits.', 'tokenforge-crucible' );
			html = say( d === main ? __( 'Global SCSS was changed somewhere else (the dashboard or a builder class sync) while you had unsaved edits.', 'tokenforge-crucible' ) : fill( changedFile, d.name ) ) +
				btn( 'theirs', __( 'Load that version', 'tokenforge-crucible' ) ) + btn( 'mine', __( 'Overwrite with mine', 'tokenforge-crucible' ) );
		}
		n.hidden = ! html;
		n.innerHTML = html;
	}

	// ---- Token lint drawer (takes the place of the cheatsheet while it is open) --------
	var lintSeq = 0;
	// Check and its fixes work on the open document.
	function lintRun() {
		var box = root.querySelector( '.tf-sdock-lint' ), seq = ++lintSeq;
		box.textContent = Lint.text.busy;
		st.source = ed.getValue();
		api( '/lint', 'POST', { source: st.source } ).then( function ( r ) {
			if ( seq !== lintSeq ) { return; } // findings of a document no longer open
			st.lintData = r && r.ok ? r.findings || [] : [];
			box.innerHTML = r && r.ok ? Lint.html( st.lintData ) : esc( ( r && r.error ) || Lint.text.failed );
		} ).catch( function () { if ( seq === lintSeq ) { box.textContent = Lint.text.failed; } } );
	}
	function lintFix( which ) {
		st.source = ed.getValue();
		var out = Lint.apply( st.source, 'all' === which ? st.lintData : [ st.lintData[ parseInt( which, 10 ) ] ] );
		// changed(): unsaved and live preview, as after typing (a plain textarea does not report setValue).
		if ( out !== st.source ) { ed.setValue( out ); changed( out ); }
		lintRun();
	}

	// ---- Cheatsheet drawer -------------------------------------------------------
	var cheatItems = [], shown = [];
	function loadCheat() {
		if ( st.cheatData ) { renderCheat(); return; }
		st.cheatData = 'loading';
		root.querySelector( '.tf-sdock-cheat-list' ).innerHTML = '<li class="tf-sdock-muted">Loading…</li>';
		api( '/cheatsheet' ).then( function ( r ) {
			st.cheatData = r.groups || [];
			cheatItems = [];
			st.cheatData.forEach( function ( g ) { ( g.items || [] ).forEach( function ( it ) { it.g = g.title; cheatItems.push( it ); } ); } );
			renderCheat();
		} ).catch( function () { st.cheatData = null; root.querySelector( '.tf-sdock-cheat-list' ).innerHTML = '<li class="tf-sdock-muted">Could not load the cheatsheet.</li>'; } );
	}
	function kindOf( it ) { return 'function' === it.k ? 'mixin' : it.k; }
	function renderCheat() {
		if ( ! root || ! Array.isArray( st.cheatData ) ) { return; }
		var q = st.cheatQ.trim().toLowerCase(), words = q.split( /\s+/ ).filter( Boolean );
		shown = cheatItems.filter( function ( it ) {
			if ( st.cheatKind && kindOf( it ) !== st.cheatKind ) { return false; }
			if ( ! words.length ) { return true; }
			var hay = ( it.n + ' ' + it.d + ' ' + it.g ).toLowerCase();
			return words.every( function ( w ) { return hay.indexOf( w ) > -1; } );
		} );
		if ( q ) {
			shown.sort( function ( a, b ) { var an = a.n.toLowerCase().indexOf( q ), bn = b.n.toLowerCase().indexOf( q ); return ( an < 0 ? 99 : an ) - ( bn < 0 ? 99 : bn ) || a.n.length - b.n.length; } );
		}
		var total = shown.length;
		shown = shown.slice( 0, 150 );
		root.querySelector( '.tf-sdock-cheat-list' ).innerHTML = shown.length ? shown.map( function ( it, i ) {
			return '<li data-i="' + i + '" title="Click to insert at the caret"><div class="tf-sdock-cheat-row"><code>' + esc( 'class' === it.k ? '.' + it.n : it.n ) + '</code><button type="button" class="tf-sdock-copy" data-copy="' + i + '" title="Copy">' + ICON.copy + '</button></div><span>' + esc( it.d ) + '</span></li>';
		} ).join( '' ) + ( total > shown.length ? '<li class="tf-sdock-muted">' + ( total - shown.length ) + ' more, refine the search</li>' : '' ) : '<li class="tf-sdock-muted">Nothing found.</li>';
	}
	// What a cheatsheet item puts into SCSS ("{{cursor}}" = where the caret lands).
	function scssFor( it ) {
		if ( 'class' === it.k ) { return '.' + it.copy; }
		if ( 'attr' === it.k ) { return '[' + it.copy + ']'; }
		return String( it.copy ).replace( /\{\s*…\s*\}\s*$/, '{\n\t{{cursor}}\n}' );
	}
	function pick( i ) {
		var it = shown[ i ];
		if ( ! it || ! ed ) { return; }
		if ( 'recipe' === it.k ) {
			// Shaped for the caret: a value inside "prop: |", a declaration or rule elsewhere.
			if ( ! ed.insertRecipe( String( it.copy ).replace( /^\?/, '' ) ) ) {
				copy( it.copy );
				status( it.copy + ' does not fit at the caret (a value needs "property:", code and text snippets are for builder elements): copied instead.', 'warn' );
			}
			ed.focus();
			return;
		}
		ed.insert( scssFor( it ) );
		ed.focus();
	}
	function copy( text, btn ) {
		var done = function () { if ( btn ) { btn.classList.add( 'is-done' ); setTimeout( function () { btn.classList.remove( 'is-done' ); }, 900 ); } };
		if ( navigator.clipboard && navigator.clipboard.writeText ) { navigator.clipboard.writeText( text ).then( done, function () {} ); return; }
		var t = document.createElement( 'textarea' ); t.value = text; document.body.appendChild( t ); t.select();
		try { document.execCommand( 'copy' ); done(); } catch ( e ) {}
		t.remove();
	}

	// ---- The class selected in the builder → its block in Global SCSS ---------------------
	function unref( v ) { return v && v.__v_isRef ? v.value : v; }
	// The builder's global class list ($_globalClasses and $_state.globalClasses are the same list).
	function builderClassList( g ) {
		var s = unref( g.$_state );
		return unref( g.$_globalClasses ) || ( s && unref( s.globalClasses ) ) || null;
	}
	function activeClassName() {
		if ( FLAT ) {
			// The first class of the selected block (or element) that has a block here, or its first class.
			var sel = window.wp && window.wp.data && window.wp.data.select( 'core/block-editor' ), blk = ! BUILDER && sel && sel.getSelectedBlock && sel.getSelectedBlock();
			var cls = String( ( blk && blk.attributes && blk.attributes.className ) || '' ).split( /\s+/ ).filter( Boolean ), text = main.ed ? main.ed.getValue() : '';
			if ( BUILDER ) { try { cls = [].concat( tb().classes() || [] ).map( String ); } catch ( e ) { cls = []; } }
			return cls.filter( function ( nm ) { return blockAt( text, nm ) > -1; } )[0] || cls[0] || '';
		}
		var g = gp();
		if ( ! g ) { return ''; }
		var all = builderClassList( g ) || [];
		var byId = function ( id ) { var c = all.find( function ( x ) { return x.id === id; } ); return c ? c.name : ''; };
		var ac = unref( g.$_activeClass );
		if ( ac && 'object' === typeof ac && ac.name ) { return ac.name; }
		if ( 'string' === typeof ac && ac ) { return byId( ac ) || ac; }
		var act = unref( g.$_activeElement );
		var ids = act && act.settings && Array.isArray( act.settings._cssGlobalClasses ) ? act.settings._cssGlobalClasses : [];
		var names = ids.map( byId ).filter( Boolean );
		var src = main.ed ? main.ed.getValue() : '';
		return names.find( function ( nm ) { return blockAt( src, nm ) > -1; } ) || names[0] || '';
	}
	// Where ".name {" starts (a top-level or nested block), or -1.
	function blockAt( src, name ) {
		var safe = name.replace( /[-\/\\^$*+?.()|[\]{}]/g, '\\$&' );
		var m = new RegExp( '(^|\\n)[ \\t]*\\.' + safe + '\\s*\\{' ).exec( src );
		return m ? m.index + m[1].length : -1;
	}
	function gotoClass() {
		if ( ! ed ) { return; }
		// Class blocks are in the Global SCSS; its compile has its say first, then this answer.
		if ( cur !== main ) { show( main ).then( gotoClass ); return; }
		var name = activeClassName();
		if ( ! name ) { status( BLOCKS ? 'Select a block with a class first.' : 'Select an element with a class (or a class in the selector) first.', 'warn' ); return; }
		var src = ed.getValue(), at = blockAt( src, name );
		if ( at > -1 ) { ed.goTo( at ); status( '.' + name ); return; }
		// No block yet: start one at the end.
		ed.goTo( src.length );
		ed.insert( ( src.trim() ? '\n\n' : '' ) + '.' + name + ' {\n\t{{cursor}}\n}' );
		status( 'New block for .' + name + ' (Save to keep it)', 'dirty' );
	}

	// ---- Events ---------------------------------------------------------------
	function onClick( e ) {
		var chip = e.target.closest( '[data-kind]' );
		if ( chip ) {
			st.cheatKind = chip.getAttribute( 'data-kind' );
			root.querySelectorAll( '.tf-sdock-chips button' ).forEach( function ( b ) { b.classList.toggle( 'is-on', b === chip ); } );
			renderCheat();
			return;
		}
		var cp = e.target.closest( '[data-copy]' );
		if ( cp ) { e.stopPropagation(); var ci = shown[ parseInt( cp.getAttribute( 'data-copy' ), 10 ) ]; if ( ci ) { copy( ci.copy, cp ); } return; }
		var li = e.target.closest( '.tf-sdock-cheat-list li[data-i]' );
		if ( li ) { pick( parseInt( li.getAttribute( 'data-i' ), 10 ) ); return; }
		var fx = e.target.closest( '[data-lint-fix]' );
		if ( fx ) { lintFix( fx.getAttribute( 'data-lint-fix' ) ); return; }
		var b = e.target.closest( '[data-a]' );
		if ( ! b ) { return; }
		var a = b.getAttribute( 'data-a' );
		if ( 'close' === a ) { close(); }
		else if ( 'side' === a ) { st.side = { bottom: 'right', right: 'left', left: 'bottom' }[ st.side ] || 'bottom'; remember(); layout(); }
		else if ( 'goto' === a ) { gotoClass(); }
		else if ( 'min' === a ) { st.min = ! st.min; remember(); layout(); }
		else if ( 'max' === a ) { st.max = ! st.max; st.min = false; remember(); layout(); }
		else if ( 'save' === a ) { save( false ); }
		else if ( 'live' === a ) {
			st.live = ! st.live; remember(); layout(); renderStatus();
			if ( st.live && anyDirty() ) { compile(); } else if ( ! st.live ) { canvasReload(); }
		}
		else if ( 'cheat' === a ) {
			st.cheat = ! st.cheat; st.lint = false; st.min = false; remember(); layout();
			if ( st.cheat ) { loadCheat(); setTimeout( function () { var q = root.querySelector( '.tf-sdock-cheat-q' ); if ( q ) { q.focus(); } }, 30 ); }
		}
		else if ( 'lint' === a ) {
			st.lint = ! st.lint; st.cheat = false; st.min = false; remember(); layout();
			if ( st.lint ) { lintRun(); }
		}
		else if ( 'theirs' === a ) {
			var of = cur;
			// The Global SCSS you load goes to the builder classes too.
			( of === main ? fetchSource( true ) : fetchFile( of, true ) ).then( function () { if ( of === main ) { main.unsent = true; } if ( st.live ) { compile(); } } );
		}
		else if ( 'mine' === a ) { save( true ); }
		else if ( 'create' === a ) { save( false, true ); }
	}

	// Resize by dragging the top edge (a shield keeps the canvas iframe from swallowing the pointer).
	function startResize( e ) {
		if ( st.min ) { return; }
		e.preventDefault();
		var shield = document.createElement( 'div' );
		shield.className = 'tf-sdock-shield';
		document.body.appendChild( shield );
		var box = BUILDER ? { left: 0, right: window.innerWidth, bottom: window.innerHeight } : preview.getBoundingClientRect();
		var move = function ( ev ) {
			if ( 'left' === st.side ) { st.w = Math.round( ev.clientX - box.left ); } else if ( 'right' === st.side ) { st.w = Math.round( box.right - ev.clientX ); } else { st.h = Math.round( box.bottom - ev.clientY ); }
			st.max = false; layout();
		};
		var up = function () {
			window.removeEventListener( 'pointermove', move );
			window.removeEventListener( 'pointerup', up );
			shield.remove();
			if ( 'left' === st.side || 'right' === st.side ) { st.w = width(); } else { st.h = height(); }
			remember();
		};
		window.addEventListener( 'pointermove', move );
		window.addEventListener( 'pointerup', up );
	}

	// ---- Shortcut (also while the canvas iframe has focus) --------------------------
	function parseShortcut( s ) {
		if ( ! s ) { return null; }
		var parts = String( s ).toLowerCase().split( '+' ), out = { ctrl: false, alt: false, shift: false, meta: false, key: '' };
		parts.forEach( function ( p ) { if ( p in out && 'key' !== p ) { out[ p ] = true; } else if ( p ) { out.key = p; } } );
		return out.key ? out : null;
	}
	var SC = parseShortcut( cfg.shortcut );
	function label() {
		if ( ! SC ) { return ''; }
		return [ SC.ctrl && 'Ctrl', SC.alt && 'Alt', SC.shift && 'Shift', SC.meta && 'Cmd', SC.key.toUpperCase() ].filter( Boolean ).join( '+' );
	}
	function codeKey( e ) {
		var c = e.code || '';
		if ( /^Key[A-Z]$/.test( c ) ) { return c.slice( 3 ).toLowerCase(); }
		if ( /^Digit\d$/.test( c ) ) { return c.slice( 5 ); }
		if ( /^F\d{1,2}$/.test( c ) ) { return c.toLowerCase(); }
		return String( e.key || '' ).toLowerCase();
	}
	function onKey( e ) {
		if ( e.repeat || ! SC || e.ctrlKey !== SC.ctrl || e.altKey !== SC.alt || e.shiftKey !== SC.shift || e.metaKey !== SC.meta || codeKey( e ) !== SC.key ) { return; }
		var t = e.composedPath ? e.composedPath()[0] : e.target;
		if ( t && t.classList && t.classList.contains( 'tf-keyrec' ) ) { return; } // recording a new shortcut
		e.preventDefault(); e.stopPropagation();
		toggle();
	}
	window.addEventListener( 'keydown', onKey, true );
	function hookFrames() {
		document.querySelectorAll( 'iframe' ).forEach( function ( f ) {
			try { var w = f.contentWindow; if ( w && ! w.__tfDockKey ) { w.__tfDockKey = true; w.addEventListener( 'keydown', onKey, true ); } } catch ( e ) {}
		} );
	}
	window.addEventListener( 'tokenforge:settings', function ( e ) {
		var d = e.detail || {};
		if ( 'dockShortcut' in d ) { SC = parseShortcut( d.dockShortcut ); if ( tab ) { tab.title = 'Global SCSS' + ( label() ? ' (' + label() + ')' : '' ); } }
		if ( 'dockTab' in d ) { cfg.tab = !! d.dockTab; layout(); }
	} );

	// ---- Saves elsewhere ---------------------------------------------------------
	var channel = null;
	try { channel = typeof window.BroadcastChannel === 'function' ? new window.BroadcastChannel( 'tokenforge' ) : null; } catch ( e ) {}
	function elsewhere( d ) {
		if ( d && 'tokenforge:css' === d.type && 'dock' !== d.from && st.open && st.loaded ) { checkRev(); if ( cur === main ) { loadFiles(); } }
	}
	if ( channel ) { channel.onmessage = function ( e ) { elsewhere( e.data ); }; }
	window.addEventListener( 'tokenforge:css', function ( e ) { elsewhere( e.detail ); } );
	// The Global SCSS and an open file are each checked against their own saved version.
	function checkRev() {
		if ( cur !== main ) { loadFiles(); }
		api( '/scss-rev' ).then( function ( r ) {
			if ( ! r || ! r.rev || r.rev === main.rev ) { return; }
			if ( ! main.dirty ) { fetchSource( false ); return; }
			// Saved elsewhere while you have unsaved text: the builder's save of the same
			// change (it wrote the same SCSS) is simply taken as saved.
			api( '/scss' ).then( function ( s ) {
				if ( s && 'string' === typeof s.source && norm( s.source ) === main.ed.getValue() ) {
					main.saved = main.ed.getValue(); main.rev = s.rev; main.dirty = false; main.fromBuilder = false; main.elsewhere = null; renderStatus(); renderNotice(); renderPicker();
				} else if ( ! main.elsewhere ) { main.elsewhere = r; renderNotice(); }
			} ).catch( function () {} );
		} ).catch( function () {} );
	}
	window.addEventListener( 'beforeunload', function ( e ) { if ( anyDirty() ) { e.preventDefault(); e.returnValue = ''; } } );

	// ---- Start ----------------------------------------------------------------
	var ticks = 0;
	setInterval( function () {
		ticks++;
		if ( ! window.TokenForgeScssEditor ) { return; }
		if ( ! root || ! root.isConnected || lostTab() || ( preview && ! preview.isConnected ) ) { layout(); }
		else if ( st.open ) {
			// Bricks' preview mode hides the dock; keep the padding in step with it.
			var hidden = preview.classList.contains( 'is-previewing' );
			if ( hidden !== root.hidden ) { layout(); }
		}
		// Other builders: a panel opened or closed moves the canvas; keep the dock over it.
		if ( BUILDER && root && root.isConnected ) { overCanvas(); }
		if ( 0 === ticks % 2 ) { hookFrames(); }
		if ( 0 === ticks % 4 && st.open && st.loaded && ! st.saving && 'visible' === document.visibilityState ) { checkRev(); }
		liveWatch();
		if ( FLAT ) {
			// A new canvas (site editor navigation, a builder that loads its canvas again) holds the saved CSS: show the unsaved text there again.
			var cd = canvasDoc();
			if ( cd !== lastCanvas ) { lastCanvas = cd; if ( cd && st.live && anyDirty() ) { compile(); } }
		}
	}, 1000 );
	var lastCanvas = null;
	// Block editor: the classes of the text being typed are offered by TokenForge's class field right away.
	if ( BLOCKS && window.wp && window.wp.hooks && window.wp.hooks.addFilter ) {
		window.wp.hooks.addFilter( 'tokenforge.editor.classes', 'tokenforge-crucible/dock', function ( rows ) {
			if ( ! Array.isArray( rows ) || ! st.loaded || ! st.enabled ) { return rows; }
			var have = {};
			rows.forEach( function ( r ) { if ( r ) { have[ r[0] ] = 1; } } );
			return rows.concat( blockNames( main.ed.getValue() ).filter( function ( n ) { return ! have[ n ]; } ).map( function ( n ) { return [ n, '' ]; } ) );
		} );
	}
	function start() {
		if ( ! window.TokenForgeScssEditor || ! mount() ) { setTimeout( start, 500 ); return; }
		layout();
		if ( st.open ) { st.open = false; open(); }
	}
	start();

	window.TokenForgeDock = { open: open, close: close, toggle: toggle, isOpen: function () { return st.open; }, save: function () { save( false ); } };
} )();
