import { ModuleWithProviders } from '@angular/core';
import { Routes, Route, RouterModule, RouteReuseStrategy } from '@angular/router';
import { FreshPageStrategy } from './base/detail-page/fresh-page.strategy';
import { unsavedChangesGuard } from './base/detail-page/unsaved-changes.guard';
import { BackupsPageComponent } from './pages/backups-page/backups-page.component';
import { SettingsPageComponent } from './pages/settings-page/settings-page.component';
import { ClientPageComponent } from './pages/client-page/client-page.component';
import { ClientsPageComponent } from './pages/clients-page/clients-page.component';
import { HelpComponent } from './pages/help/help.component';
import { ClientsHelpPageComponent } from './pages/help/pages/clients-help-page/clients-help-page.component';
import { IntroductionPageComponent } from './pages/help/pages/introduction-page/introduction-page.component';
import { MaterialsHelpPageComponent } from './pages/help/pages/materials-help-page/materials-help-page.component';
import { OrdersHelpPageComponent } from './pages/help/pages/orders-help-page/orders-help-page.component';
import { ProductsHelpPageComponent } from './pages/help/pages/products-help-page/products-help-page.component';
import { PurchasesHelpPageComponent } from './pages/help/pages/purchases-help-page/purchases-help-page.component';
import { SalesHelpPageComponent } from './pages/help/pages/sales-help-page/sales-help-page.component';
import { ToolsHelpPageComponent } from './pages/help/pages/tools-help-page/tools-help-page.component';
import { ProductionHelpPageComponent } from './pages/help/pages/production-help-page/production-help-page.component';
import { PricesHelpPageComponent } from './pages/help/pages/prices-help-page/prices-help-page.component';
import { DeletingHelpPageComponent } from './pages/help/pages/deleting-help-page/deleting-help-page.component';
import { BackupsHelpPageComponent } from './pages/help/pages/backups-help-page/backups-help-page.component';
import { HomePageComponent } from './pages/home-page/home-page.component';
import { MaterialPageComponent } from './pages/material-page/material-page.component';
import { MaterialsPageComponent } from './pages/materials-page/materials-page.component';
import { OrderPageComponent } from './pages/order-page/order-page.component';
import { OrdersPageComponent } from './pages/orders-page/orders-page.component';
import { ProductPageComponent } from './pages/product-page/product-page.component';
import { ProductsPageComponent } from './pages/products-page/products-page.component';
import { PurchasePageComponent } from './pages/purchase-page/purchase-page.component';
import { PurchasesPageComponent } from './pages/purchases-page/purchases-page.component';
import { SalePageComponent } from './pages/sale-page/sale-page.component';
import { SalesPageComponent } from './pages/sales-page/sales-page.component';
import { ToolPageComponent } from './pages/tool-page/tool-page.component';
import { ToolsPageComponent } from './pages/tools-page/tools-page.component';

const appRoutes: Routes = [
    { path: '', component: HomePageComponent },

    { path: 'purchases', component: PurchasesPageComponent },
    { path: 'purchases/:materialId', component: PurchasesPageComponent },
    { path: 'purchase/:action', component: PurchasePageComponent, canDeactivate: [unsavedChangesGuard] },
    { path: 'purchase/:action/:id', component: PurchasePageComponent, canDeactivate: [unsavedChangesGuard] },

    { path: 'tools', component: ToolsPageComponent },
    { path: 'tool/:action', component: ToolPageComponent, canDeactivate: [unsavedChangesGuard] },
    { path: 'tool/:action/:id', component: ToolPageComponent, canDeactivate: [unsavedChangesGuard] },

    { path: 'orders', component: OrdersPageComponent },
    { path: 'orders/:clientId', component: OrdersPageComponent },
    { path: 'order/:action', component: OrderPageComponent, canDeactivate: [unsavedChangesGuard] },
    { path: 'order/:action/:id', component: OrderPageComponent, canDeactivate: [unsavedChangesGuard] },

    { path: 'clients', component: ClientsPageComponent },
    { path: 'client/:action', component: ClientPageComponent, canDeactivate: [unsavedChangesGuard] },
    { path: 'client/:action/:id', component: ClientPageComponent, canDeactivate: [unsavedChangesGuard] },

    { path: 'products', component: ProductsPageComponent },
    { path: 'product/:action', component: ProductPageComponent, canDeactivate: [unsavedChangesGuard] },
    { path: 'product/:action/:id', component: ProductPageComponent, canDeactivate: [unsavedChangesGuard] },

    { path: 'materials', component: MaterialsPageComponent },
    { path: 'material/:action', component: MaterialPageComponent, canDeactivate: [unsavedChangesGuard] },
    { path: 'material/:action/:id', component: MaterialPageComponent, canDeactivate: [unsavedChangesGuard] },

    { path: 'sales', component: SalesPageComponent },
    { path: 'sale/:action', component: SalePageComponent, canDeactivate: [unsavedChangesGuard] },
    { path: 'sale/:action/:id', component: SalePageComponent, canDeactivate: [unsavedChangesGuard] },

    { path: 'backups', component: BackupsPageComponent },
    { path: 'settings', component: SettingsPageComponent, canDeactivate: [unsavedChangesGuard] },

    {
        path: 'help', component: HelpComponent, children: [
            // Los temas y su orden están en `pages/help/help-topics.ts`.
            { path: '', pathMatch: 'full', redirectTo: 'introduction' },
            { path: 'introduction', component: IntroductionPageComponent },
            { path: 'materials', component: MaterialsHelpPageComponent },
            { path: 'tools', component: ToolsHelpPageComponent },
            { path: 'purchases', component: PurchasesHelpPageComponent },
            { path: 'products', component: ProductsHelpPageComponent },
            { path: 'production', component: ProductionHelpPageComponent },
            { path: 'prices', component: PricesHelpPageComponent },
            { path: 'clients', component: ClientsHelpPageComponent },
            { path: 'orders', component: OrdersHelpPageComponent },
            { path: 'sales', component: SalesHelpPageComponent },
            { path: 'deleting', component: DeletingHelpPageComponent },
            { path: 'backups', component: BackupsHelpPageComponent },
        ]
    },
];

export const appRoutingProviders: any[] = [
    { provide: RouteReuseStrategy, useClass: FreshPageStrategy },
];
export const routing: ModuleWithProviders<Route> = RouterModule.forRoot(appRoutes, {
    useHash: true,
    // Si se cancela una navegación (por ejemplo, para no perder cambios), el historial queda como estaba.
    canceledNavigationResolution: 'computed',
});