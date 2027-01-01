//! Tauri native menu construction adapter.

use tauri::menu::{Menu, MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::{Manager, Runtime};

use crate::host::MenuLabels;

use super::spec::{MenuItemId, MenuItemSpec, MenuPlatform, SubmenuEntry, build_menu_spec};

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
