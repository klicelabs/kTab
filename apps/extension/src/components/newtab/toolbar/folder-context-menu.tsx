import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
} from "@ktab/ui/components/motion/context-menu";
import { Icon } from "@ktab/ui/icons/icon";
import type { ReactElement } from "react";
import { glassDropdownItem, glassMenu } from "@ktab/ui/product/glass";
import { useMoveDialogStore } from "../../../stores/move-dialog-store";
import { useSetupStore } from "../../../stores/setup-store";
import { useRenameStore } from "../../../stores/rename-store";
import { useSelectionStore } from "../../../stores/selection-store";
import type { Folder } from "../../../types";

export interface FolderContextMenuProps {
	folder: Folder;
	/** Trigger element; the caller supplies its own ContextMenuTrigger wrapper. */
	children: ReactElement;
	isLiquid: boolean;
	resolvedDark: boolean;
	/** The viewed location: Open is removed, not disabled. */
	isActiveLocation?: boolean;
	onSelectFolder?: (id: string) => void;
	onNewRootFolder?: () => void;
	onNewSubfolder?: (parentId: string) => void;
	onDeleteFolder?: (id: string) => void;
}

/**
 * The one folder menu, shared by every surface that can show a folder:
 * visible toolbar tabs and the hidden-folder overflow rows. Both the surface
 * (`glassMenu`) and the rows (`glassDropdownItem`) read the semantic shape
 * roles, so all three corner tiers move this menu exactly like any other app
 * context menu. The caller owns only the trigger; the actions live here.
 */
export function FolderContextMenu({
	folder,
	children,
	isLiquid,
	resolvedDark,
	isActiveLocation = false,
	onSelectFolder,
	onNewRootFolder,
	onNewSubfolder,
	onDeleteFolder,
}: FolderContextMenuProps) {
	const beginRename = useRenameStore((s) => s.begin);
	const openMoveDialog = useMoveDialogStore((s) => s.open);
	// The motion menu paints its own active pill, so the item must not stack a
	// second native hover/focus background underneath it.
	const itemClass = glassDropdownItem(isLiquid, resolvedDark, {
		pillOwned: true,
	});

	return (
		<ContextMenu>
			{children}
			<ContextMenuContent className={glassMenu(isLiquid, resolvedDark)}>
				{/* Open is a no-op on the viewed location: remove it entirely
				    (identity by id, never by label) rather than disabling. */}
				{!isActiveLocation && (
					<ContextMenuItem
						className={itemClass}
						onSelect={() => onSelectFolder?.(folder.id)}
					>
						<Icon name="folder" size={14} />
						Open
					</ContextMenuItem>
				)}
				<ContextMenuItem className={itemClass} onSelect={onNewRootFolder}>
					<Icon name="folder-plus" size={14} />
					New Folder
				</ContextMenuItem>
				<ContextMenuItem
					className={itemClass}
					onSelect={() => onNewSubfolder?.(folder.id)}
				>
					<Icon name="folder-plus" size={14} />
					New subfolder
				</ContextMenuItem>
				<ContextMenuItem
					className={itemClass}
					onSelect={() => beginRename({ kind: "folder", id: folder.id })}
				>
					<Icon name="pencil" size={14} />
					Rename
				</ContextMenuItem>
				<ContextMenuItem
					className={itemClass}
					onSelect={() =>
						useSelectionStore
							.getState()
							.toggle({ id: folder.id, kind: "folder", sourceId: null })
					}
				>
					<Icon name="check-square" size={14} />
					Select
				</ContextMenuItem>
				<ContextMenuItem
					className={itemClass}
					onSelect={() => {
						const selected = useSelectionStore.getState().selectedIds;
						openMoveDialog(
							selected.includes(folder.id) ? selected : [folder.id],
						);
					}}
				>
					<Icon name="folder" size={14} />
					Move to…
				</ContextMenuItem>
				{/* Only nested folders can dissolve into a parent grid; the
				    store re-validates, this just keeps the item honest. */}
				{(folder.parentId ?? null) !== null && (
					<ContextMenuItem
						className={itemClass}
						onSelect={() => useSetupStore.getState().ungroupFolder(folder.id)}
					>
						<Icon name="ungroup" size={14} />
						Ungroup
					</ContextMenuItem>
				)}
				<ContextMenuSeparator />
				<ContextMenuItem
					className={itemClass}
					tone="destructive"
					onSelect={() => onDeleteFolder?.(folder.id)}
				>
					<Icon name="trash" size={14} />
					Delete
				</ContextMenuItem>
			</ContextMenuContent>
		</ContextMenu>
	);
}
