"""
Python model 'erp_dynamics.py'
Translated using PySD
"""

from pathlib import Path
import numpy as np

from pysd.py_backend.statefuls import Integ
from pysd import Component

__pysd_version__ = "3.14.3"

__data = {"scope": None, "time": lambda: 0}

_root = Path(__file__).parent


component = Component()

#######################################################################
#                          CONTROL VARIABLES                          #
#######################################################################

_control_vars = {
    "initial_time": lambda: 0,
    "final_time": lambda: 30,
    "time_step": lambda: 1,
    "saveper": lambda: time_step(),
}


def _init_outer_references(data):
    for key in data:
        __data[key] = data[key]


@component.add(name="Time")
def time():
    """
    Current time of the model.
    """
    return __data["time"]()


@component.add(
    name="INITIAL TIME", units="Days", comp_type="Constant", comp_subtype="Normal"
)
def initial_time():
    """
    The initial time for the simulation.
    """
    return __data["time"].initial_time()


@component.add(
    name="FINAL TIME", units="Days", comp_type="Constant", comp_subtype="Normal"
)
def final_time():
    """
    The final time for the simulation.
    """
    return __data["time"].final_time()


@component.add(
    name="TIME STEP", units="Days", comp_type="Constant", comp_subtype="Normal"
)
def time_step():
    """
    The time step for the simulation.
    """
    return __data["time"].time_step()


@component.add(
    name="SAVEPER",
    units="Days",
    comp_type="Auxiliary",
    comp_subtype="Normal",
    depends_on={"time_step": 1},
)
def saveper():
    """
    The save time step for the simulation.
    """
    return __data["time"].saveper()


#######################################################################
#                           MODEL VARIABLES                           #
#######################################################################


@component.add(
    name="Demand_Rate", units="Units/Day", comp_type="Constant", comp_subtype="Normal"
)
def demand_rate():
    return 35


@component.add(
    name="Target_Stock", units="Units", comp_type="Constant", comp_subtype="Normal"
)
def target_stock():
    return 300


@component.add(
    name="Supplier_Lead_Time", units="Days", comp_type="Constant", comp_subtype="Normal"
)
def supplier_lead_time():
    return 5


@component.add(
    name="Unit_Price", units="USD/Unit", comp_type="Constant", comp_subtype="Normal"
)
def unit_price():
    return 120


@component.add(
    name="Unit_Cost", units="USD/Unit", comp_type="Constant", comp_subtype="Normal"
)
def unit_cost():
    return 65


@component.add(
    name="Combined_Discount",
    units="Dimensionless",
    comp_type="Constant",
    comp_subtype="Normal",
)
def combined_discount():
    return 0.25


@component.add(
    name="Replenishment_Rate",
    units="Units/Day",
    comp_type="Auxiliary",
    comp_subtype="Normal",
    depends_on={"target_stock": 1, "inventory_on_hand": 1, "supplier_lead_time": 1},
)
def replenishment_rate():
    return float(
        np.maximum(0, (target_stock() - inventory_on_hand()) / supplier_lead_time())
    )


@component.add(
    name="Fulfillment_Rate",
    units="Units/Day",
    comp_type="Auxiliary",
    comp_subtype="Normal",
    depends_on={"demand_rate": 1, "backorder_queue": 1, "inventory_on_hand": 1},
)
def fulfillment_rate():
    return float(np.minimum(demand_rate() + backorder_queue(), inventory_on_hand()))


@component.add(
    name="Unmet_Demand_Rate",
    units="Units/Day",
    comp_type="Auxiliary",
    comp_subtype="Normal",
    depends_on={"demand_rate": 1},
)
def unmet_demand_rate():
    return demand_rate()


@component.add(
    name="Revenue_Inflow",
    units="USD/Day",
    comp_type="Auxiliary",
    comp_subtype="Normal",
    depends_on={"fulfillment_rate": 1, "unit_price": 1, "combined_discount": 1},
)
def revenue_inflow():
    return fulfillment_rate() * unit_price() * (1 - combined_discount())


@component.add(
    name="Procurement_Outflow",
    units="USD/Day",
    comp_type="Auxiliary",
    comp_subtype="Normal",
    depends_on={"replenishment_rate": 1, "unit_cost": 1},
)
def procurement_outflow():
    return replenishment_rate() * unit_cost()


@component.add(
    name="Inventory_On_Hand",
    units="Units",
    comp_type="Stateful",
    comp_subtype="Integ",
    depends_on={"_integ_inventory_on_hand": 1},
    other_deps={
        "_integ_inventory_on_hand": {
            "initial": {},
            "step": {"replenishment_rate": 1, "fulfillment_rate": 1},
        }
    },
)
def inventory_on_hand():
    return _integ_inventory_on_hand()


_integ_inventory_on_hand = Integ(
    lambda: replenishment_rate() - fulfillment_rate(),
    lambda: 250,
    "_integ_inventory_on_hand",
)


@component.add(
    name="Backorder_Queue",
    units="Units",
    comp_type="Stateful",
    comp_subtype="Integ",
    depends_on={"_integ_backorder_queue": 1},
    other_deps={
        "_integ_backorder_queue": {
            "initial": {},
            "step": {"unmet_demand_rate": 1, "fulfillment_rate": 1},
        }
    },
)
def backorder_queue():
    return _integ_backorder_queue()


_integ_backorder_queue = Integ(
    lambda: unmet_demand_rate() - fulfillment_rate(),
    lambda: 5,
    "_integ_backorder_queue",
)


@component.add(
    name="Operating_Cash_Reserve",
    units="USD",
    comp_type="Stateful",
    comp_subtype="Integ",
    depends_on={"_integ_operating_cash_reserve": 1},
    other_deps={
        "_integ_operating_cash_reserve": {
            "initial": {},
            "step": {"revenue_inflow": 1, "procurement_outflow": 1},
        }
    },
)
def operating_cash_reserve():
    return _integ_operating_cash_reserve()


_integ_operating_cash_reserve = Integ(
    lambda: revenue_inflow() - procurement_outflow(),
    lambda: 50000,
    "_integ_operating_cash_reserve",
)
