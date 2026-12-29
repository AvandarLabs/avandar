//! Native desktop menu specification, platform shortcuts, Tauri builder, and dispatch.

use tauri::menu::{
    HELP_SUBMENU_ID, Menu, MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder,
    WINDOW_SUBMENU_ID,
};
use tauri::{Manager, Runtime};

use crate::host::{CloseReason, MenuAction, MenuLabels};

/// Target desktop platform used to select native menu placement and accelerators.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum MenuPlatform {
    /// macOS application menu bar layout and `Cmd` shortcuts.
    MacOs,
    /// Windows window menu bar layout and `Ctrl` shortcuts.
    Windows,
    /// Linux window menu bar layout and `Ctrl` shortcuts.
    Linux,
}

impl MenuPlatform {
    /// Returns the compile-time target platform.
    #[must_use]
    pub const fn current() -> Self {
        #[cfg(target_os = "macos")]
        {
            Self::MacOs
        }
        #[cfg(target_os = "windows")]
        {
            Self::Windows
        }
        #[cfg(not(any(target_os = "macos", target_os = "windows")))]
        {
            Self::Linux
        }
    }
}

/// Fixed native menu item identifiers shared across menu building and dispatch.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum MenuItemId {
    /// Open About surface.
    About,
    /// Close active window.
    Close,
    /// Quit application.
    Quit,
    /// Edit undo.
    Undo,
    /// Edit redo.
    Redo,
    /// Edit cut.
    Cut,
    /// Edit copy.
    Copy,
    /// Edit paste.
    Paste,
    /// Edit select all.
    SelectAll,
    /// Minimize window.
    Minimize,
    /// Zoom or maximize window.
    Zoom,
}

impl MenuItemId {
    /// Complete list of fixed menu items supported by the desktop host.
    pub const ALL: [Self; 11] = [
        Self::About,
        Self::Close,
        Self::Quit,
        Self::Undo,
        Self::Redo,
        Self::Cut,
        Self::Copy,
        Self::Paste,
        Self::SelectAll,
        Self::Minimize,
        Self::Zoom,
    ];

    /// Returns the fixed menu identifier string for this item.
    #[must_use]
    pub const fn as_id(self) -> &'static str {
        match self {
            Self::About => "menu.about",
            Self::Close => "menu.close",
            Self::Quit => "menu.quit",
            Self::Undo => "menu.undo",
            Self::Redo => "menu.redo",
            Self::Cut => "menu.cut",
            Self::Copy => "menu.copy",
            Self::Paste => "menu.paste",
            Self::SelectAll => "menu.select_all",
            Self::Minimize => "menu.minimize",
            Self::Zoom => "menu.zoom",
        }
    }

    /// Parses a fixed menu identifier string into a [`MenuItemId`].
    #[must_use]
    pub fn from_id(id: &str) -> Option<Self> {
        match id {
            "menu.about" => Some(Self::About),
            "menu.close" => Some(Self::Close),
            "menu.quit" => Some(Self::Quit),
            "menu.undo" => Some(Self::Undo),
            "menu.redo" => Some(Self::Redo),
            "menu.cut" => Some(Self::Cut),
            "menu.copy" => Some(Self::Copy),
            "menu.paste" => Some(Self::Paste),
            "menu.select_all" => Some(Self::SelectAll),
            "menu.minimize" => Some(Self::Minimize),
            "menu.zoom" => Some(Self::Zoom),
            _ => None,
        }
    }

    /// Returns the platform keyboard accelerator string for this menu item, if any.
    #[must_use]
    pub const fn accelerator(self, platform: MenuPlatform) -> Option<&'static str> {
        match (platform, self) {
            (MenuPlatform::MacOs, Self::Close) => Some("Cmd+W"),
            (MenuPlatform::MacOs, Self::Quit) => Some("Cmd+Q"),
            (MenuPlatform::MacOs, Self::Undo) => Some("Cmd+Z"),
            (MenuPlatform::MacOs, Self::Redo) => Some("Shift+Cmd+Z"),
            (MenuPlatform::MacOs, Self::Cut) => Some("Cmd+X"),
            (MenuPlatform::MacOs, Self::Copy) => Some("Cmd+C"),
            (MenuPlatform::MacOs, Self::Paste) => Some("Cmd+V"),
            (MenuPlatform::MacOs, Self::SelectAll) => Some("Cmd+A"),
            (MenuPlatform::MacOs, Self::Minimize) => Some("Cmd+M"),
            (MenuPlatform::Windows | MenuPlatform::Linux, Self::Close) => Some("Ctrl+W"),
            (MenuPlatform::Windows | MenuPlatform::Linux, Self::Quit) => Some("Ctrl+Q"),
            (MenuPlatform::Windows | MenuPlatform::Linux, Self::Undo) => Some("Ctrl+Z"),
            (MenuPlatform::Windows | MenuPlatform::Linux, Self::Redo) => Some("Ctrl+Y"),
            (MenuPlatform::Windows | MenuPlatform::Linux, Self::Cut) => Some("Ctrl+X"),
            (MenuPlatform::Windows | MenuPlatform::Linux, Self::Copy) => Some("Ctrl+C"),
            (MenuPlatform::Windows | MenuPlatform::Linux, Self::Paste) => Some("Ctrl+V"),
            (MenuPlatform::Windows | MenuPlatform::Linux, Self::SelectAll) => Some("Ctrl+A"),
            (MenuPlatform::Windows | MenuPlatform::Linux, Self::Minimize) => Some("Ctrl+M"),
            (_, Self::About | Self::Zoom) => None,
        }
    }
}

/// Standard native text-editing command dispatched by the Edit menu.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum EditAction {
    /// Undo last edit.
    Undo,
    /// Redo undone edit.
    Redo,
    /// Cut selection.
    Cut,
    /// Copy selection.
    Copy,
    /// Paste clipboard content.
    Paste,
    /// Select all content.
    SelectAll,
}

/// Standard native window-management command dispatched by the Window menu.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum WindowAction {
    /// Minimize the active window.
    Minimize,
    /// Zoom or maximize the active window.
    Zoom,
}

/// Typed host action resulting from invoking a native menu item.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum MenuDispatch {
    /// Emit an ordered `menu` host event to the renderer.
    EmitHostMenu(MenuAction),
    /// Route through the shutdown coordinator for `CloseReason`.
    RequestClose(CloseReason),
    /// Perform a standard native edit action.
    Edit(EditAction),
    /// Perform a standard native window action.
    Window(WindowAction),
}

/// Single localized item specification inside a [`SubmenuSpec`].
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MenuItemSpec {
    /// Fixed item identifier.
    pub id: MenuItemId,
    /// Localized item text.
    pub label: String,
    /// Platform keyboard accelerator, if any.
    pub accelerator: Option<&'static str>,
    /// Whether Tauri builds this item as a native predefined responder item.
    pub is_predefined: bool,
}

/// Entry inside a native submenu specification.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum SubmenuEntry {
    /// Actionable menu item.
    Item(MenuItemSpec),
    /// Visual divider line.
    Separator,
}

/// Submenu specification with optional native role identifier, localized title, and entries.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SubmenuSpec {
    /// Optional Tauri native submenu identifier (e.g. `WINDOW_SUBMENU_ID`, `HELP_SUBMENU_ID`).
    pub id: Option<&'static str>,
    /// Localized submenu title.
    pub title: String,
    /// Ordered entries inside this submenu.
    pub entries: Vec<SubmenuEntry>,
}

/// Platform-specific native menu bar specification.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct MenuSpec {
    /// Ordered top-level submenus.
    pub submenus: Vec<SubmenuSpec>,
}

impl MenuSpec {
    /// Returns every actionable item across all submenus in menu-bar order.
    #[must_use]
    pub fn items(&self) -> Vec<&MenuItemSpec> {
        self.submenus
            .iter()
            .flat_map(|submenu| submenu.entries.iter())
            .filter_map(|entry| match entry {
                SubmenuEntry::Item(item) => Some(item),
                SubmenuEntry::Separator => None,
            })
            .collect()
    }
}

/// Maps a [`MenuItemId`] to its typed [`MenuDispatch`] outcome.
#[must_use]
pub const fn dispatch_menu_item(item: MenuItemId) -> MenuDispatch {
    match item {
        MenuItemId::About => MenuDispatch::EmitHostMenu(MenuAction::About),
        MenuItemId::Close => MenuDispatch::RequestClose(CloseReason::Window),
        MenuItemId::Quit => MenuDispatch::RequestClose(CloseReason::Quit),
        MenuItemId::Undo => MenuDispatch::Edit(EditAction::Undo),
        MenuItemId::Redo => MenuDispatch::Edit(EditAction::Redo),
        MenuItemId::Cut => MenuDispatch::Edit(EditAction::Cut),
        MenuItemId::Copy => MenuDispatch::Edit(EditAction::Copy),
        MenuItemId::Paste => MenuDispatch::Edit(EditAction::Paste),
        MenuItemId::SelectAll => MenuDispatch::Edit(EditAction::SelectAll),
        MenuItemId::Minimize => MenuDispatch::Window(WindowAction::Minimize),
        MenuItemId::Zoom => MenuDispatch::Window(WindowAction::Zoom),
    }
}

/// Resolves a raw menu identifier string into its typed [`MenuDispatch`] outcome.
#[must_use]
pub fn dispatch_menu_id(id: &str) -> Option<MenuDispatch> {
    MenuItemId::from_id(id).map(dispatch_menu_item)
}

fn menu_item_spec(
    id: MenuItemId,
    label: &str,
    platform: MenuPlatform,
    is_predefined: bool,
) -> SubmenuEntry {
    SubmenuEntry::Item(MenuItemSpec {
        id,
        label: label.to_owned(),
        accelerator: id.accelerator(platform),
        is_predefined,
    })
}

fn build_edit_submenu(labels: &MenuLabels, platform: MenuPlatform) -> SubmenuSpec {
    SubmenuSpec {
        id: None,
        title: labels.edit.clone(),
        entries: vec![
            menu_item_spec(MenuItemId::Undo, &labels.undo, platform, true),
            menu_item_spec(MenuItemId::Redo, &labels.redo, platform, true),
            SubmenuEntry::Separator,
            menu_item_spec(MenuItemId::Cut, &labels.cut, platform, true),
            menu_item_spec(MenuItemId::Copy, &labels.copy, platform, true),
            menu_item_spec(MenuItemId::Paste, &labels.paste, platform, true),
            menu_item_spec(MenuItemId::SelectAll, &labels.select_all, platform, true),
        ],
    }
}

fn build_window_submenu(labels: &MenuLabels, platform: MenuPlatform) -> SubmenuSpec {
    SubmenuSpec {
        id: Some(WINDOW_SUBMENU_ID),
        title: labels.window.clone(),
        entries: vec![
            menu_item_spec(MenuItemId::Minimize, &labels.minimize, platform, true),
            menu_item_spec(MenuItemId::Zoom, &labels.zoom, platform, true),
        ],
    }
}

/// Builds the platform-specific native menu specification from localized [`MenuLabels`].
#[must_use]
pub fn build_menu_spec(labels: &MenuLabels, platform: MenuPlatform) -> MenuSpec {
    let edit = build_edit_submenu(labels, platform);
    let window = build_window_submenu(labels, platform);

    let submenus = match platform {
        MenuPlatform::MacOs => vec![
            SubmenuSpec {
                id: None,
                title: labels.app.clone(),
                entries: vec![
                    menu_item_spec(MenuItemId::About, &labels.about, platform, false),
                    SubmenuEntry::Separator,
                    menu_item_spec(MenuItemId::Quit, &labels.quit, platform, false),
                ],
            },
            SubmenuSpec {
                id: None,
                title: labels.file.clone(),
                entries: vec![menu_item_spec(
                    MenuItemId::Close,
                    &labels.close,
                    platform,
                    false,
                )],
            },
            edit,
            window,
            SubmenuSpec {
                id: Some(HELP_SUBMENU_ID),
                title: labels.help.clone(),
                entries: Vec::new(),
            },
        ],
        MenuPlatform::Windows | MenuPlatform::Linux => vec![
            SubmenuSpec {
                id: None,
                title: labels.file.clone(),
                entries: vec![
                    menu_item_spec(MenuItemId::Close, &labels.close, platform, false),
                    SubmenuEntry::Separator,
                    menu_item_spec(MenuItemId::Quit, &labels.quit, platform, false),
                ],
            },
            edit,
            window,
            SubmenuSpec {
                id: Some(HELP_SUBMENU_ID),
                title: labels.help.clone(),
                entries: vec![menu_item_spec(
                    MenuItemId::About,
                    &labels.about,
                    platform,
                    false,
                )],
            },
        ],
    };

    MenuSpec { submenus }
}

/// Returns minimal startup menu labels used only before the renderer installs Lingui labels.
#[must_use]
pub fn default_bootstrap_menu_labels(app_name: &str) -> MenuLabels {
    MenuLabels {
        app: app_name.to_owned(),
        file: "File".to_owned(),
        edit: "Edit".to_owned(),
        window: "Window".to_owned(),
        help: "Help".to_owned(),
        about: format!("About {app_name}"),
        close: "Close Window".to_owned(),
        quit: format!("Quit {app_name}"),
        undo: "Undo".to_owned(),
        redo: "Redo".to_owned(),
        cut: "Cut".to_owned(),
        copy: "Copy".to_owned(),
        paste: "Paste".to_owned(),
        select_all: "Select All".to_owned(),
        minimize: "Minimize".to_owned(),
        zoom: "Zoom".to_owned(),
    }
}

fn append_predefined_item<'a, R: Runtime, M: Manager<R>>(
    manager: &'a M,
    builder: SubmenuBuilder<'a, R, M>,
    item: &MenuItemSpec,
) -> tauri::Result<SubmenuBuilder<'a, R, M>> {
    let predefined = match item.id {
        MenuItemId::Undo => PredefinedMenuItem::undo(manager, Some(&item.label))?,
        MenuItemId::Redo => PredefinedMenuItem::redo(manager, Some(&item.label))?,
        MenuItemId::Cut => PredefinedMenuItem::cut(manager, Some(&item.label))?,
        MenuItemId::Copy => PredefinedMenuItem::copy(manager, Some(&item.label))?,
        MenuItemId::Paste => PredefinedMenuItem::paste(manager, Some(&item.label))?,
        MenuItemId::SelectAll => PredefinedMenuItem::select_all(manager, Some(&item.label))?,
        MenuItemId::Minimize => PredefinedMenuItem::minimize(manager, Some(&item.label))?,
        MenuItemId::Zoom => PredefinedMenuItem::maximize(manager, Some(&item.label))?,
        MenuItemId::About | MenuItemId::Close | MenuItemId::Quit => {
            return append_custom_item(manager, builder, item);
        }
    };
    Ok(builder.item(&predefined))
}

fn append_custom_item<'a, R: Runtime, M: Manager<R>>(
    manager: &'a M,
    builder: SubmenuBuilder<'a, R, M>,
    item: &MenuItemSpec,
) -> tauri::Result<SubmenuBuilder<'a, R, M>> {
    let mut item_builder = MenuItemBuilder::with_id(item.id.as_id(), &item.label);
    if let Some(accelerator) = item.accelerator {
        item_builder = item_builder.accelerator(accelerator);
    }
    let built = item_builder.build(manager)?;
    Ok(builder.item(&built))
}

/// Builds a native Tauri [`Menu`] from validated localized [`MenuLabels`].
///
/// # Errors
///
/// Returns a Tauri error if native menu construction fails.
pub fn build_tauri_menu<R: Runtime, M: Manager<R>>(
    manager: &M,
    labels: &MenuLabels,
) -> tauri::Result<Menu<R>> {
    let spec = build_menu_spec(labels, MenuPlatform::current());
    let mut menu_builder = MenuBuilder::new(manager);

    for submenu_spec in &spec.submenus {
        let mut submenu_builder = submenu_spec.id.map_or_else(
            || SubmenuBuilder::new(manager, &submenu_spec.title),
            |id| SubmenuBuilder::with_id(manager, id, &submenu_spec.title),
        );
        for entry in &submenu_spec.entries {
            submenu_builder = match entry {
                SubmenuEntry::Separator => submenu_builder.separator(),
                SubmenuEntry::Item(item) if item.is_predefined => {
                    append_predefined_item(manager, submenu_builder, item)?
                }
                SubmenuEntry::Item(item) => append_custom_item(manager, submenu_builder, item)?,
            };
        }
        let submenu = submenu_builder.build()?;
        menu_builder = menu_builder.item(&submenu);
    }

    menu_builder.build()
}
